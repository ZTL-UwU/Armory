import type { PowerSource } from '../asusd/platform.js';
import { AdwPreferencesGroup, AdwSwitchRow } from '@gtkx/jsx/adw';
import { useSetting } from '@gtkx/react';
import schema from '../../data/dev.ztluwu.armory.gschema.xml';
import { describeBrightness } from '../asusd/aura.js';
import { describeProfile, setProfileForSource, sortProfiles } from '../asusd/platform.js';
import { ChoiceRow } from '../components/choice-row.js';
import { Page } from '../components/page.js';
import { RemoteSwitchRow } from '../components/remote-switch-row.js';
import { useDevices } from '../hooks/asusd.js';
import { usePanelDisplay } from '../hooks/panel-display.js';
import { useIsOnBattery } from '../hooks/power-supply.js';
import { useAttempt } from '../hooks/use-attempt.js';
import { useRemote } from '../hooks/use-remote.js';

const KEEP = -1;
const DO_NOT_CHANGE = { value: KEEP, label: 'Do not change' };

const SOURCES = {
  ac: {
    title: 'On AC Power',
    switchProperty: 'ChangePlatformProfileOnAc',
    profileProperty: 'PlatformProfileOnAc',
    brightnessKey: 'keyboard-brightness-ac',
  },
  battery: {
    title: 'On Battery',
    switchProperty: 'ChangePlatformProfileOnBattery',
    profileProperty: 'PlatformProfileOnBattery',
    brightnessKey: 'keyboard-brightness-battery',
  },
} as const;

function ModeRow({ source }: { source: PowerSource }) {
  const { platform } = useDevices();
  const snapshot = useRemote(platform);
  const activeSource = useIsOnBattery()
    ? 'battery'
    : 'ac';
  const attempt = useAttempt();
  const { switchProperty, profileProperty } = SOURCES[source];
  const profile = snapshot[profileProperty];

  if (profile === undefined || snapshot[switchProperty] === undefined)
    return null;

  const choose = (value: number) => attempt(async () => {
    if (value === KEEP) {
      await platform.set(switchProperty, false);
      return;
    }
    await setProfileForSource(platform, source, value, activeSource);
    await platform.set(switchProperty, true);
  });

  return (
    <ChoiceRow
      title="Performance Mode"
      choices={[
        DO_NOT_CHANGE,
        ...sortProfiles(snapshot.PlatformProfileChoices ?? []).map(value => ({ value, label: describeProfile(value).label })),
      ]}
      value={snapshot[switchProperty] ? profile : KEEP}
      onChoose={value => void choose(value)}
    />
  );
}

function KeyboardRow({ source }: { source: PowerSource }) {
  const { SupportedBrightness: levels } = useRemote(useDevices().aura);
  const [brightness, setBrightness] = useSetting(schema, SOURCES[source].brightnessKey);

  if (!levels?.length)
    return null;

  return (
    <ChoiceRow
      title="Keyboard Brightness"
      choices={[
        DO_NOT_CHANGE,
        ...levels.map(value => ({
          value,
          label: describeBrightness(value),
        })),
      ]}
      value={brightness}
      onChoose={setBrightness}
    />
  );
}

export function AutomationPage() {
  const { platform, armoury } = useDevices();
  const { modes } = usePanelDisplay();
  const [isRateAutomatic, setIsRateAutomatic] = useSetting(schema, 'automatic-refresh-rate');
  const [runsInBackground, setRunsInBackground] = useSetting(schema, 'run-in-background');
  const hasNvidiaGpu = armoury.has('nv_dynamic_boost') || armoury.has('nv_temp_target');

  return (
    <Page>
      <AdwPreferencesGroup title={SOURCES.ac.title} description="Applied when the charger is connected">
        <ModeRow source="ac" />
        <KeyboardRow source="ac" />
      </AdwPreferencesGroup>
      <AdwPreferencesGroup title={SOURCES.battery.title} description="Applied when the charger is disconnected">
        <ModeRow source="battery" />
        <KeyboardRow source="battery" />
        {hasNvidiaGpu && (
          <RemoteSwitchRow
            object={platform}
            property="DisableNvidiaPowerdOnBattery"
            title="Stop NVIDIA Dynamic Boost"
            subtitle="Stops the nvidia-powerd service, which can keep the GPU awake"
          />
        )}
      </AdwPreferencesGroup>
      <AdwPreferencesGroup
        title="Armory"
        description="asusd switches the performance mode by itself. Armory has to be running for the keyboard brightness and the refresh rate."
      >
        {modes && modes.rates.length > 1 && (
          <AdwSwitchRow
            title="Automatic Refresh Rate"
            subtitle="Fastest on AC power, slowest on battery"
            active={isRateAutomatic}
            onNotifyActive={setIsRateAutomatic}
          />
        )}
        <AdwSwitchRow
          title="Run in Background"
          subtitle="Keep Armory running after its window is closed"
          active={runsInBackground}
          onNotifyActive={setRunsInBackground}
        />
      </AdwPreferencesGroup>
    </Page>
  );
}
