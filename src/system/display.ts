import type { VariantInput, VariantValue } from '@gtkx/gi/glib';
import * as Gio from '@gtkx/gi/gio';
import { Variant } from '@gtkx/gi/glib';

const MUTTER = 'org.gnome.Mutter.DisplayConfig';
const MUTTER_PATH = '/org/gnome/Mutter/DisplayConfig';

type StateSignature = '(ua((ssss)a(siiddada{sv})a{sv})a(iiduba(ssss)a{sv})a{sv})';
const CONFIG_SIGNATURE = '(uua(iiduba(ssa{sv}))a{sv})';

type DisplayState = VariantValue<StateSignature>;
type Monitor = DisplayState[1][number];
type Mode = Monitor[1][number];
type DisplayConfig = VariantInput<typeof CONFIG_SIGNATURE>;

/** Checks a configuration without using it, or uses it until the monitors change or the session ends. */
export const ApplyMethod = { Verify: 0, Temporary: 1 } as const;

export interface PanelModes {
  /** Name of the connector, such as `eDP-1`. */
  readonly connector: string;
  /** Refresh rates in Hz the panel offers at its current resolution, in ascending order. */
  readonly rates: readonly number[];
  readonly currentRate: number;
  readonly isVariable: boolean;
  /** Changes whenever a monitor is plugged in or out. */
  readonly monitors: string;
}

const flag = (properties: Record<string, Variant>, name: string) => properties[name]?.deepUnpack<'b'>() === true;

const isVariable = (mode: Mode) => mode[6]['refresh-rate-mode']?.deepUnpack<'s'>() === 'variable';

const currentMode = (monitor: Monitor) => monitor[1].find(mode => flag(mode[6], 'is-current'));

/** The mode of a monitor with another refresh rate that changes nothing else about the current one. */
function modeWithRate(monitor: Monitor, rate: number): Mode | undefined {
  const current = currentMode(monitor);
  const candidates = monitor[1].filter(mode =>
    current && mode[1] === current[1] && mode[2] === current[2] && Math.round(mode[3]) === rate);
  return candidates.find(mode => isVariable(mode) === isVariable(current!)) ?? candidates[0];
}

function findPanel(state: DisplayState): Monitor | undefined {
  return state[1].find(monitor => flag(monitor[2], 'is-builtin') && currentMode(monitor));
}

/** The refresh rates of the built-in panel, or null while it is off or missing. */
export function panelModesOf(state: DisplayState): PanelModes | null {
  const panel = findPanel(state);
  const current = panel && currentMode(panel);
  if (!current)
    return null;

  const rates = panel[1]
    .filter(mode => mode[1] === current[1] && mode[2] === current[2])
    .map(mode => Math.round(mode[3]));

  return {
    connector: panel[0][0],
    rates: [
      ...new Set(rates),
    ].sort((a, b) => a - b),
    currentRate: Math.round(current[3]),
    isVariable: isVariable(current),
    monitors: state[1].map(monitor => monitor[0].join(':')).sort().join(','),
  };
}

/** The current configuration of every monitor, with another refresh rate for the built-in panel. */
export function configWithPanelRate(state: DisplayState, rate: number, method: number): DisplayConfig | null {
  const [serial, monitors, logicalMonitors, properties] = state;
  const panel = findPanel(state);
  const panelMode = panel && modeWithRate(panel, rate);
  if (!panelMode)
    return null;

  const logical: DisplayConfig[2] = [];
  for (const [x, y, scale, transform, isPrimary, members] of logicalMonitors) {
    const configured: DisplayConfig[2][number][5] = [];
    for (const [connector] of members) {
      const monitor = monitors.find(candidate => candidate[0][0] === connector);
      const mode = monitor === panel
        ? panelMode
        : monitor && currentMode(monitor);
      if (!monitor || !mode)
        return null;
      // Mutter resets what a configuration leaves out.
      const kept = ['color-mode', 'rgb-range'].filter(name => name in monitor[2]);
      configured.push([
        connector,
        mode[0],
        Object.fromEntries(kept.map(name => [name, monitor[2][name]!])),
      ]);
    }
    logical.push([
      x,
      y,
      scale,
      transform,
      isPrimary,
      configured,
    ]);
  }

  const layoutMode = properties['layout-mode'];
  const canSetLayout = layoutMode && flag(properties, 'supports-changing-layout-mode');
  return [
    serial,
    method,
    logical,
    canSetLayout
      ? { 'layout-mode': layoutMode }
      : {},
  ];
}

/** The rate to use on a power source: the fastest one on AC, and on battery the slowest that is still smooth. */
export function automaticRate(rates: readonly number[], isOnBattery: boolean): number | null {
  if (rates.length === 0)
    return null;
  if (!isOnBattery)
    return Math.max(...rates);
  return Math.min(...rates.filter(rate => rate >= 59), Math.max(...rates));
}

/** The built-in panel, as the GNOME compositor drives it. */
export class PanelDisplay {
  readonly #listeners = new Set<() => void>();
  #connection: Gio.DBusConnection | null = null;
  #subscription = 0;
  #modes: PanelModes | null = null;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** Null without a built-in panel, and on a desktop other than GNOME. */
  readonly getSnapshot = (): PanelModes | null => this.#modes;

  async start(): Promise<void> {
    const connection = await Gio.busGet(Gio.BusType.SESSION);
    this.#connection = connection;
    this.#subscription = connection.signalSubscribe(
      MUTTER,
      MUTTER,
      'MonitorsChanged',
      MUTTER_PATH,
      null,
      Gio.DBusSignalFlags.NONE,
      () => void this.#refresh(),
    );
    await this.#refresh();
  }

  stop(): void {
    if (this.#subscription)
      this.#connection?.signalUnsubscribe(this.#subscription);
    this.#subscription = 0;
    this.#connection = null;
  }

  async setRate(rate: number, method: number = ApplyMethod.Temporary): Promise<void> {
    const connection = this.#connection;
    if (!connection)
      throw new Error('The display settings are not available.');

    const config = configWithPanelRate(await this.#readState(connection), rate, method);
    if (!config)
      throw new Error(`The built-in display has no ${rate} Hz mode.`);
    await connection.call(
      MUTTER,
      MUTTER_PATH,
      MUTTER,
      'ApplyMonitorsConfig',
      new Variant(CONFIG_SIGNATURE, config),
      null,
      Gio.DBusCallFlags.NONE,
      -1,
    );
    await this.#refresh();
  }

  async #readState(connection: Gio.DBusConnection): Promise<DisplayState> {
    const reply = await connection.call(
      MUTTER,
      MUTTER_PATH,
      MUTTER,
      'GetCurrentState',
      null,
      null,
      Gio.DBusCallFlags.NONE,
      -1,
    );
    return reply.deepUnpack<StateSignature>();
  }

  async #refresh(): Promise<void> {
    if (!this.#connection)
      return;
    try {
      this.#modes = panelModesOf(await this.#readState(this.#connection));
    }
    catch {
      this.#modes = null;
    }
    for (const listener of this.#listeners)
      listener();
  }
}
