import type { Slash } from '../asusd/client.js';
import { AdwPreferencesGroup } from '@gtkx/jsx/adw';
import { MAX_SLASH_INTERVAL, SLASH_EVENTS, SLASH_MODES } from '../asusd/slash.js';
import { ChoiceRow } from '../components/choice-row.js';
import { Page } from '../components/page.js';
import { RemoteSwitchRow } from '../components/remote-switch-row.js';
import { SliderRow } from '../components/slider-row.js';
import { useAttempt } from '../hooks/use-attempt.js';
import { useRemote } from '../hooks/use-remote.js';

const toPercent = (brightness: number) => Math.round(brightness / 255 * 100);

export function LightBarPage({ slash }: { slash: Slash }) {
  const attempt = useAttempt();
  const { Enabled: isEnabled = false, Brightness: brightness, Mode: mode, Interval: interval } = useRemote(slash);

  return (
    <Page>
      <AdwPreferencesGroup title="Slash Lighting" description="The light bar on the lid">
        <RemoteSwitchRow object={slash} property="Enabled" title="Light Bar" />
        <ChoiceRow
          title="Animation"
          choices={SLASH_MODES.map(({ id, label }) => ({ value: id as number, label }))}
          value={mode}
          sensitive={isEnabled}
          onChoose={value => void attempt(() => slash.set('Mode', value))}
        />
        {brightness !== undefined && (
          <SliderRow
            title="Brightness"
            // asusd turns the light bar off at zero, which the switch is for.
            min={5}
            max={100}
            step={5}
            value={Math.max(toPercent(brightness), 5)}
            format={value => `${value}%`}
            sensitive={isEnabled}
            onCommit={value => void attempt(() => slash.set('Brightness', Math.round(value / 100 * 255)))}
          />
        )}
        {interval !== undefined && (
          <SliderRow
            title="Pause"
            subtitle="Between two runs of the animation"
            min={0}
            max={MAX_SLASH_INTERVAL}
            value={interval}
            format={value => value === 0
              ? 'None'
              : String(value)}
            sensitive={isEnabled}
            onCommit={value => void attempt(() => slash.set('Interval', value))}
          />
        )}
      </AdwPreferencesGroup>
      <AdwPreferencesGroup title="When to Light Up">
        {SLASH_EVENTS.map(({ property, label }) =>
          <RemoteSwitchRow key={property} object={slash} property={property} title={label} sensitive={isEnabled} />)}
      </AdwPreferencesGroup>
    </Page>
  );
}
