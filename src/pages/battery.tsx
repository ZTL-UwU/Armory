import { useToast } from '@gtkx/components';
import * as Gtk from '@gtkx/gi/gtk';
import { AdwActionRow, AdwPreferencesGroup } from '@gtkx/jsx/adw';
import { GtkButton, GtkLevelBar } from '@gtkx/jsx/gtk';
import { Page } from '../components/page.js';
import { SliderRow } from '../components/slider-row.js';
import { useDevices } from '../hooks/asusd.js';
import { useBattery } from '../hooks/power-supply.js';
import { useAttempt } from '../hooks/use-attempt.js';
import { useRemote } from '../hooks/use-remote.js';
import { batteryDraw, describeBatteryState } from '../system/battery.js';

/** The lowest limit asusd accepts. */
const MIN_CHARGE_LIMIT = 20;

function StatusGroup() {
  const battery = useRemote(useBattery());
  const { Percentage: percentage, Capacity: health, ChargeCycles: cycles, EnergyFull, EnergyFullDesign } = battery;
  const draw = batteryDraw(battery);

  if (percentage === undefined)
    return null;

  return (
    <AdwPreferencesGroup title="Status">
      <AdwActionRow
        title={`${Math.round(percentage)}%`}
        subtitle={describeBatteryState(battery)}
        suffix={(
          <GtkLevelBar
            accessibleLabel="Charge"
            minValue={0}
            maxValue={100}
            value={percentage}
            widthRequest={200}
            valign={Gtk.Align.CENTER}
          />
        )}
      />
      {draw !== null && draw !== 0 && (
        <AdwActionRow
          title={draw > 0
            ? 'Power Draw'
            : 'Charging Power'}
          subtitle={`${Math.abs(draw).toFixed(1)} W`}
          cssClasses={['property']}
        />
      )}
      {health !== undefined && health > 0 && (
        <AdwActionRow
          title="Health"
          subtitle={EnergyFull && EnergyFullDesign
            ? `${Math.round(health)}%, ${EnergyFull.toFixed(1)} of ${EnergyFullDesign.toFixed(1)} Wh`
            : `${Math.round(health)}%`}
          cssClasses={['property']}
        />
      )}
      {cycles !== undefined && cycles > 0 && (
        <AdwActionRow title="Charge Cycles" subtitle={String(cycles)} cssClasses={['property']} />
      )}
    </AdwPreferencesGroup>
  );
}

function ChargingGroup() {
  const { platform } = useDevices();
  const { ChargeControlEndThreshold: limit } = useRemote(platform);
  const attempt = useAttempt();
  const toast = useToast();

  if (limit === undefined)
    return null;

  const chargeFully = async () => {
    const isStarted = await attempt(async () => {
      await platform.call('OneShotFullCharge');
      await platform.refresh();
    });
    if (isStarted)
      toast.show({ title: 'The battery will charge to 100% once' });
  };

  return (
    <AdwPreferencesGroup title="Charging" description="A lower limit slows down the aging of a laptop that stays plugged in">
      <SliderRow
        title="Charge Limit"
        value={limit}
        min={MIN_CHARGE_LIMIT}
        max={100}
        step={5}
        marks={[60, 80, 100]}
        format={value => `${value}%`}
        onCommit={value => void attempt(() => platform.set('ChargeControlEndThreshold', value))}
      />
      <AdwActionRow
        title="Charge to 100% Once"
        subtitle="Ignores the limit for a single charge"
        suffix={(
          <GtkButton
            label="Charge Fully"
            valign={Gtk.Align.CENTER}
            sensitive={limit < 100}
            onClicked={() => void chargeFully()}
          />
        )}
      />
    </AdwPreferencesGroup>
  );
}

export function BatteryPage() {
  return (
    <Page>
      <StatusGroup />
      <ChargingGroup />
    </Page>
  );
}
