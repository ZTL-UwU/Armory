import type { LimitInfo } from '../asusd/armoury.js';
import type { ArmouryAttribute, Devices, FanCurves } from '../asusd/client.js';
import * as Gtk from '@gtkx/gi/gtk';
import { AdwPreferencesGroup, AdwSwitchRow, AdwToggle, AdwToggleGroup } from '@gtkx/jsx/adw';
import { GtkBox, GtkButton, GtkLabel } from '@gtkx/jsx/gtk';
import { useEffect, useState } from 'react';
import { CPU_LIMITS, GPU_LIMITS, rangeOf } from '../asusd/armoury.js';
import { describeFan } from '../asusd/fan-curves.js';
import { describeProfile, EPP_OPTIONS, eppProperty } from '../asusd/platform.js';
import { ChoiceRow } from '../components/choice-row.js';
import { FanCurveChart } from '../components/fan-curve-chart.js';
import { ModeSelector } from '../components/mode-selector.js';
import { Page } from '../components/page.js';
import { RemoteSwitchRow } from '../components/remote-switch-row.js';
import { SliderRow } from '../components/slider-row.js';
import { useDevices } from '../hooks/asusd.js';
import { useIsOnBattery } from '../hooks/power-supply.js';
import { useAttempt } from '../hooks/use-attempt.js';
import { useFanCurves } from '../hooks/use-fan-curves.js';
import { useReadings } from '../hooks/use-readings.js';
import { useRemote } from '../hooks/use-remote.js';

/** Time asusd takes to apply the limits of another mode or power source. */
const LIMITS_SETTLE_TIME = 600;

interface FanCurvesGroupProps {
  readonly curves: ReturnType<typeof useFanCurves>;
  readonly profile: number;
  readonly onToggle: (isEnabled: boolean) => void;
}

function FanCurvesGroup({ curves: { curves, save, reset }, profile, onToggle }: FanCurvesGroupProps) {
  const [chosenFan, setChosenFan] = useState<string | null>(null);
  const readings = useReadings();
  const curve = curves.find(({ fan }) => fan === chosenFan) ?? curves[0];

  if (!curve)
    return null;
  const isEnabled = curves.some(candidate => candidate.isEnabled);

  return (
    <AdwPreferencesGroup
      title="Fan Curves"
      description={`Used in ${describeProfile(profile).label} mode`}
      headerSuffix={(
        <GtkButton
          label="Reset"
          valign={Gtk.Align.CENTER}
          cssClasses={['flat']}
          tooltipText="Restore the factory curves of this mode"
          onClicked={() => void reset()}
        />
      )}
    >
      <AdwSwitchRow
        title="Custom Fan Curves"
        subtitle={isEnabled ? 'The fans follow the curves below' : 'The firmware controls the fans'}
        active={isEnabled}
        onNotifyActive={onToggle}
      />
      <GtkBox orientation={Gtk.Orientation.VERTICAL} spacing={12} marginTop={12} cssClasses={['card']}>
        <AdwToggleGroup
          accessibleLabel="Fan"
          halign={Gtk.Align.CENTER}
          marginTop={12}
          activeName={curve.fan}
          onNotifyActiveName={setChosenFan}
        >
          {curves.map(({ fan }) => <AdwToggle key={fan} name={fan} label={describeFan(fan)} />)}
        </AdwToggleGroup>
        <FanCurveChart
          key={`${profile} ${curve.fan}`}
          label={describeFan(curve.fan)}
          points={curve.points}
          temperature={curve.fan === 'CPU'
            ? readings?.cpuTemperature ?? null
            : null}
          sensitive={isEnabled}
          onCommit={points => void save({ ...curve, points })}
        />
        <GtkLabel
          label="Drag a point to move it. With the keyboard, choose one with Page Up and Page Down and move it with the arrow keys."
          wrap
          justify={Gtk.Justification.CENTER}
          marginStart={12}
          marginEnd={12}
          marginBottom={12}
          cssClasses={['caption', 'dim-label']}
        />
      </GtkBox>
    </AdwPreferencesGroup>
  );
}

function LimitRow({ attribute, info, sensitive }: { attribute: ArmouryAttribute; info: LimitInfo; sensitive: boolean }) {
  const attempt = useAttempt();
  const range = rangeOf(useRemote(attribute));

  if (!range)
    return null;

  return (
    <SliderRow
      title={info.title}
      subtitle={info.subtitle}
      value={range.value}
      min={range.min}
      max={range.max}
      step={range.step}
      marks={range.defaultValue === null
        ? []
        : [range.defaultValue]}
      format={value => `${value} ${info.unit}`}
      sensitive={sensitive}
      onCommit={value => void attempt(() => attribute.set('CurrentValue', value))}
    />
  );
}

interface LimitsGroupsProps {
  readonly platform: Devices['platform'];
  readonly armoury: Devices['armoury'];
  readonly needsCurves: boolean;
}

function LimitsGroups({ platform, armoury, needsCurves }: LimitsGroupsProps) {
  const attempt = useAttempt();
  const isOnBattery = useIsOnBattery();
  const { EnablePptGroup: isEnabled, PlatformProfile: profile } = useRemote(platform);

  const present = (limits: readonly LimitInfo[]) => limits.flatMap((info) => {
    const attribute = armoury.get(info.name);
    return attribute && rangeOf(attribute.getSnapshot())
      ? [
          { info, attribute },
        ]
      : [];
  });
  const cpuLimits = present(CPU_LIMITS);
  const gpuLimits = present(GPU_LIMITS);

  useEffect(() => {
    // asusd keeps other limits for each mode and power source, and reports only some of the changes.
    const timer = setTimeout(() => {
      platform.refresh().catch(() => {});
      for (const { name } of [
        ...CPU_LIMITS,
        ...GPU_LIMITS,
      ])
        armoury.get(name)?.refresh().catch(() => {});
    }, LIMITS_SETTLE_TIME);
    return () => clearTimeout(timer);
  }, [
    platform,
    armoury,
    profile,
    isEnabled,
    isOnBattery,
  ]);

  if (isEnabled === undefined || cpuLimits.length + gpuLimits.length === 0)
    return null;

  const restoreDefaults = () => attempt(async () => {
    for (const { attribute } of [
      ...cpuLimits,
      ...gpuLimits,
    ]) {
      await attribute.call('RestoreDefault');
      await attribute.refresh();
    }
  });

  return (
    <>
      <AdwPreferencesGroup
        title="Power Limits"
        description="Kept separately for each mode, on AC power and on battery"
        headerSuffix={(
          <GtkButton
            label="Reset"
            valign={Gtk.Align.CENTER}
            cssClasses={['flat']}
            sensitive={isEnabled}
            tooltipText="Restore the default limits of this mode"
            onClicked={() => void restoreDefaults()}
          />
        )}
      >
        <RemoteSwitchRow
          object={platform}
          property="EnablePptGroup"
          title="Custom Power Limits"
          subtitle={needsCurves ? 'Turn on custom fan curves first' : 'Replace the limits this mode comes with'}
          sensitive={!needsCurves || isEnabled}
        />
        {cpuLimits.map(({ info, attribute }) =>
          <LimitRow key={info.name} info={info} attribute={attribute} sensitive={isEnabled} />)}
      </AdwPreferencesGroup>
      {gpuLimits.length > 0 && (
        <AdwPreferencesGroup title="Dedicated GPU" description="Follows the custom power limits switch">
          {gpuLimits.map(({ info, attribute }) =>
            <LimitRow key={info.name} info={info} attribute={attribute} sensitive={isEnabled} />)}
        </AdwPreferencesGroup>
      )}
    </>
  );
}

function EnergyPreferenceGroup({ platform, profile }: { platform: Devices['platform']; profile: number }) {
  const attempt = useAttempt();
  const snapshot = useRemote(platform);
  const property = eppProperty(profile);
  const preference = property ? snapshot[property] : undefined;

  if (!property || preference === undefined)
    return null;

  return (
    <AdwPreferencesGroup title="Processor">
      <RemoteSwitchRow
        object={platform}
        property="PlatformProfileLinkedEpp"
        title="Set the Energy Preference with the Mode"
        subtitle="Tell the CPU how to weigh speed against power use"
      />
      <ChoiceRow
        title="Energy Preference"
        subtitle={`Used in ${describeProfile(profile).label} mode`}
        choices={EPP_OPTIONS}
        value={preference}
        sensitive={snapshot.PlatformProfileLinkedEpp ?? false}
        onChoose={value => void attempt(() => platform.set(property, value))}
      />
    </AdwPreferencesGroup>
  );
}

function CoolingGroups({ devices, fanCurves, profile }: { devices: Devices; fanCurves: FanCurves; profile: number }) {
  const { platform, armoury } = devices;
  const attempt = useAttempt();
  const { EnablePptGroup: hasCustomLimits } = useRemote(platform);
  const curves = useFanCurves(fanCurves, profile);

  const toggleCurves = async (isEnabled: boolean) => {
    // asusd only accepts custom limits along with custom curves, so they go together.
    if (!isEnabled && hasCustomLimits && !await attempt(() => platform.set('EnablePptGroup', false)))
      return;
    await curves.setEnabled(isEnabled);
  };

  return (
    <>
      <FanCurvesGroup curves={curves} profile={profile} onToggle={isEnabled => void toggleCurves(isEnabled)} />
      <LimitsGroups
        platform={platform}
        armoury={armoury}
        needsCurves={!curves.curves.some(({ isEnabled }) => isEnabled)}
      />
    </>
  );
}

export function FansPage() {
  const devices = useDevices();
  const { platform, armoury, fanCurves } = devices;
  const { PlatformProfile: profile } = useRemote(platform);

  return (
    <Page>
      <ModeSelector />
      {fanCurves && profile !== undefined
        ? <CoolingGroups devices={devices} fanCurves={fanCurves} profile={profile} />
        : <LimitsGroups platform={platform} armoury={armoury} needsCurves={false} />}
      {profile !== undefined && <EnergyPreferenceGroup platform={platform} profile={profile} />}
    </Page>
  );
}
