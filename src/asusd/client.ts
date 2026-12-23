import type { Variant } from '@gtkx/gi/glib';
import type { InterfaceSpec } from '../dbus/remote-object.js';
import * as Gio from '@gtkx/gi/gio';
import { describeError } from '../dbus/errors.js';
import { RemoteObject } from '../dbus/remote-object.js';
import { ARMOURY, ASUSD_NAME, AURA, FAN_CURVES, PLATFORM, SLASH } from './interfaces.js';

const OBJECT_MANAGER = 'org.freedesktop.DBus.ObjectManager';
const REDISCOVER_DELAY = 300;

export type Platform = RemoteObject<typeof PLATFORM['properties']>;
export type FanCurves = RemoteObject<typeof FAN_CURVES['properties']>;
export type ArmouryAttribute = RemoteObject<typeof ARMOURY['properties']>;
export type Aura = RemoteObject<typeof AURA['properties']>;
export type Slash = RemoteObject<typeof SLASH['properties']>;

/** What asusd exposes on this laptop. */
export interface Devices {
  readonly platform: Platform;
  readonly fanCurves: FanCurves | null;
  /** Firmware attributes by name, such as `ppt_pl1_spl` or `gpu_mux_mode`. */
  readonly armoury: ReadonlyMap<string, ArmouryAttribute>;
  readonly aura: Aura | null;
  readonly slash: Slash | null;
}

export type AsusdState
  = | { readonly status: 'connecting' }
    | { readonly status: 'unavailable'; readonly reason: string }
    | { readonly status: 'ready'; readonly devices: Devices };

type ManagedObjects = Record<string, Record<string, Record<string, Variant>>>;

/** Finds asusd's objects on the system bus and follows the daemon as it stops, restarts and adds devices. */
export class AsusdClient {
  readonly #listeners = new Set<() => void>();
  #state: AsusdState = { status: 'connecting' };
  #connection: Gio.DBusConnection | null = null;
  #nameWatch = 0;
  #objectsWatch = 0;
  #rediscovery: NodeJS.Timeout | undefined;
  #generation = 0;
  #isRunning = false;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  readonly getSnapshot = (): AsusdState => this.#state;

  async start(): Promise<void> {
    this.#isRunning = true;
    try {
      const connection = await Gio.busGet(Gio.BusType.SYSTEM);
      if (!this.#isRunning || this.#connection)
        return;
      this.#connection = connection;
      this.#objectsWatch = connection.signalSubscribe(
        ASUSD_NAME,
        OBJECT_MANAGER,
        null,
        null,
        null,
        Gio.DBusSignalFlags.NONE,
        () => this.#scheduleDiscovery(),
      );
      this.#nameWatch = Gio.busWatchNameOnConnection(
        connection,
        ASUSD_NAME,
        Gio.BusNameWatcherFlags.NONE,
        () => void this.#discover(),
        () => this.#lose('The asusd service is not running.'),
      );
    }
    catch (error) {
      this.#lose(describeError(error));
    }
  }

  stop(): void {
    this.#isRunning = false;
    clearTimeout(this.#rediscovery);
    if (this.#nameWatch)
      Gio.busUnwatchName(this.#nameWatch);
    if (this.#objectsWatch)
      this.#connection?.signalUnsubscribe(this.#objectsWatch);
    this.#nameWatch = 0;
    this.#objectsWatch = 0;
    this.#connection = null;
    this.#setState({ status: 'connecting' });
  }

  #scheduleDiscovery(): void {
    clearTimeout(this.#rediscovery);
    this.#rediscovery = setTimeout(() => void this.#discover(), REDISCOVER_DELAY);
  }

  async #discover(): Promise<void> {
    const connection = this.#connection;
    if (!connection)
      return;
    const generation = ++this.#generation;

    try {
      const reply = await connection.call(
        ASUSD_NAME,
        '/',
        OBJECT_MANAGER,
        'GetManagedObjects',
        null,
        null,
        Gio.DBusCallFlags.NONE,
        -1,
      );
      if (generation !== this.#generation || connection !== this.#connection)
        return;
      const [objects] = reply.deepUnpack<'(a{oa{sa{sv}}})'>();
      const devices = collectDevices(connection, objects);
      // While the daemon starts it owns its name before it exports its objects, which it then announces.
      if (devices)
        this.#setState({ status: 'ready', devices });
      else
        this.#setState({ status: 'unavailable', reason: 'The asusd service does not support this device.' });
    }
    catch (error) {
      if (generation === this.#generation)
        this.#lose(describeError(error));
    }
  }

  #lose(reason: string): void {
    this.#generation++;
    this.#setState({ status: 'unavailable', reason });
  }

  #setState(state: AsusdState): void {
    const previous = this.#state;
    this.#state = state;
    for (const listener of this.#listeners)
      listener();
    if (previous.status === 'ready')
      disposeDevices(previous.devices);
  }
}

function collectDevices(connection: Gio.DBusConnection, objects: ManagedObjects): Devices | null {
  const paths = (spec: InterfaceSpec) => Object.keys(objects).filter(path => spec.name in objects[path]!);
  const open = <P extends Record<string, string>>(path: string, spec: InterfaceSpec<P>) =>
    new RemoteObject(connection, ASUSD_NAME, path, spec, objects[path]![spec.name]);
  const openFirst = <P extends Record<string, string>>(spec: InterfaceSpec<P>) => {
    const [path] = paths(spec);
    return path === undefined
      ? null
      : open(path, spec);
  };

  const platform = openFirst(PLATFORM);
  if (!platform)
    return null;

  return {
    platform,
    fanCurves: openFirst(FAN_CURVES),
    armoury: new Map(paths(ARMOURY).map(path => [
      path.split('/').at(-1)!,
      open(path, ARMOURY),
    ])),
    aura: openFirst(AURA),
    slash: openFirst(SLASH),
  };
}

function disposeDevices({ platform, fanCurves, armoury, aura, slash }: Devices): void {
  for (const object of [
    platform,
    fanCurves,
    ...armoury.values(),
    aura,
    slash,
  ])
    object?.dispose();
}
