import type { GpuMode, GpuSwitches } from '../asusd/gpu-mode.js';
import type { AttributeSwitchRowProps } from '../components/attribute-switch-row.js';
import * as Gtk from '@gtkx/gi/gtk';
import { AdwActionRow, AdwBanner, AdwPreferencesGroup, AdwToggle, AdwToggleGroup } from '@gtkx/jsx/adw';
import { useSetting } from '@gtkx/react';
import { useState } from 'react';
import schema from '../../data/dev.ztluwu.armory.gschema.xml';
import { availableGpuModes, DISABLE_ATTRIBUTE, GPU_MODES, gpuModeOf, MUX_ATTRIBUTE, queueGpuMode } from '../asusd/gpu-mode.js';
import { AttributeSwitchRow } from '../components/attribute-switch-row.js';
import { Page } from '../components/page.js';
import { useDevices } from '../hooks/asusd.js';
import { usePanelDisplay } from '../hooks/panel-display.js';
import { useAttempt } from '../hooks/use-attempt.js';
import { useRemote } from '../hooks/use-remote.js';
import { requestRestart } from '../system/session.js';

const AUTOMATIC = 'automatic';

const PANEL_SWITCHES: readonly AttributeSwitchRowProps[] = [
  {
    name: 'panel_od',
    title: 'Panel Overdrive',
    subtitle: 'Shortens the response time of the panel, with some ghosting',
  },
  {
    name: 'mini_led_mode',
    title: 'Mini-LED Zones',
    subtitle: 'Dim the backlight behind dark parts of the picture',
  },
  {
    name: 'screen_auto_brightness',
    title: 'Automatic Brightness',
    subtitle: 'Let the firmware follow the light around the laptop',
  },
];

const describeGpuMode = (mode: GpuMode) => GPU_MODES.find(info => info.mode === mode)!;

/** The GPU mode in use, and the one asusd has queued for the next restart. */
function useGpuMode() {
  const { armoury } = useDevices();
  const disable = useRemote(armoury.get(DISABLE_ATTRIBUTE));
  const mux = useRemote(armoury.get(MUX_ATTRIBUTE));
  const attempt = useAttempt();
  const [requested, setRequested] = useState<GpuMode | null>(null);

  const switches: GpuSwitches = { disable: disable.CurrentValue, mux: mux.CurrentValue };
  const queued = ({ CurrentValue, QueuedGpuValue }: typeof mux) =>
    QueuedGpuValue !== undefined && QueuedGpuValue >= 0
      ? QueuedGpuValue
      : CurrentValue;
  const current = gpuModeOf(switches);
  const next = requested ?? gpuModeOf({
    disable: queued(disable),
    mux: queued(mux),
  });

  const choose = async (mode: GpuMode) => {
    setRequested(mode);
    await attempt(() => queueGpuMode(mode, switches, armoury));
    setRequested(null);
  };

  return {
    modes: availableGpuModes(switches),
    current,
    next,
    choose,
    isBusy: requested !== null,
  };
}

function GpuModeGroup({ gpu }: { gpu: ReturnType<typeof useGpuMode> }) {
  // A laptop with only one way to use its GPUs has nothing to choose.
  if (gpu.modes.length < 2)
    return null;

  return (
    <AdwPreferencesGroup title="Graphics Mode" description={describeGpuMode(gpu.next).description}>
      <AdwToggleGroup
        accessibleLabel="Graphics mode"
        homogeneous
        sensitive={!gpu.isBusy}
        activeName={gpu.next}
        onNotifyActiveName={(name) => {
          const chosen = gpu.modes.find(({ mode }) => mode === name);
          if (chosen && chosen.mode !== gpu.next)
            void gpu.choose(chosen.mode);
        }}
      >
        {gpu.modes.map(({ mode, label }) => <AdwToggle key={mode} name={mode} label={label} />)}
      </AdwToggleGroup>
    </AdwPreferencesGroup>
  );
}

function DisplayGroup() {
  const { armoury } = useDevices();
  const { panel, modes } = usePanelDisplay();
  const [isAutomatic, setIsAutomatic] = useSetting(schema, 'automatic-refresh-rate');
  const attempt = useAttempt();

  const canChooseRate = modes !== null && modes.rates.length > 1;
  const switches = PANEL_SWITCHES.filter(({ name }) => armoury.has(name));

  if (!canChooseRate && switches.length === 0)
    return null;

  const chooseRate = (name: string) => {
    setIsAutomatic(name === AUTOMATIC);
    if (name !== AUTOMATIC)
      void attempt(() => panel.setRate(Number(name)));
  };

  return (
    <AdwPreferencesGroup title="Built-in Display">
      {canChooseRate && (
        <AdwActionRow
          title="Refresh Rate"
          subtitle={isAutomatic
            ? `${modes.currentRate} Hz now. Fastest on AC power, slowest on battery`
            : 'Lasts until you log out'}
          suffix={(
            <AdwToggleGroup
              accessibleLabel="Refresh rate"
              valign={Gtk.Align.CENTER}
              activeName={isAutomatic
                ? AUTOMATIC
                : String(modes.currentRate)}
              onNotifyActiveName={(name) => {
                if (name !== null && name !== (isAutomatic
                  ? AUTOMATIC
                  : String(modes.currentRate))) {
                  chooseRate(name);
                }
              }}
            >
              {[
                <AdwToggle key={AUTOMATIC} name={AUTOMATIC} label="Auto" />,
                ...modes.rates.map(rate => <AdwToggle key={rate} name={String(rate)} label={`${rate} Hz`} />),
              ]}
            </AdwToggleGroup>
          )}
        />
      )}
      {switches.map(info => <AttributeSwitchRow key={info.name} {...info} />)}
    </AdwPreferencesGroup>
  );
}

export function GraphicsPage() {
  const gpu = useGpuMode();
  const attempt = useAttempt();

  return (
    <Page banner={(
      <AdwBanner
        title={`Restart to switch from ${describeGpuMode(gpu.current).label} to ${describeGpuMode(gpu.next).label} graphics`}
        buttonLabel="Restart…"
        revealed={gpu.current !== gpu.next && !gpu.isBusy}
        onButtonClicked={() => void attempt(requestRestart)}
      />
    )}
    >
      <GpuModeGroup gpu={gpu} />
      <DisplayGroup />
    </Page>
  );
}
