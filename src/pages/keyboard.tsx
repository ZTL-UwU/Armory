import type { Color, EffectData, ZonePower } from '../asusd/aura.js';
import type { Aura } from '../asusd/client.js';
import * as Gdk from '@gtkx/gi/gdk';
import * as Gtk from '@gtkx/gi/gtk';
import { AdwActionRow, AdwPreferencesGroup, AdwSwitchRow, AdwToggle, AdwToggleGroup } from '@gtkx/jsx/adw';
import { GtkColorDialog, GtkColorDialogButton } from '@gtkx/jsx/gtk';
import { describeBrightness, describeMode, describeZone, DIRECTIONS, SPEEDS, withZoneState, ZONE_STATES } from '../asusd/aura.js';
import { ChoiceRow } from '../components/choice-row.js';
import { Page } from '../components/page.js';
import { useAttempt } from '../hooks/use-attempt.js';
import { useRemote } from '../hooks/use-remote.js';

function toRgba([red, green, blue]: Color) {
  return new Gdk.RGBA({
    red: red / 255,
    green: green / 255,
    blue: blue / 255,
    alpha: 1,
  });
}

function toColor({ red, green, blue }: Gdk.RGBA): Color {
  return [
    Math.round(red * 255),
    Math.round(green * 255),
    Math.round(blue * 255),
  ];
}

function BrightnessGroup({ aura }: { aura: Aura }) {
  const attempt = useAttempt();
  const { Brightness: brightness, SupportedBrightness: levels } = useRemote(aura);

  if (brightness === undefined || !levels?.length)
    return null;

  return (
    <AdwPreferencesGroup title="Brightness">
      <AdwToggleGroup
        accessibleLabel="Keyboard brightness"
        homogeneous
        activeName={String(brightness)}
        onNotifyActiveName={(name) => {
          if (name !== null && name !== String(brightness))
            void attempt(() => aura.set('Brightness', Number(name)));
        }}
      >
        {levels.map(level => <AdwToggle key={level} name={String(level)} label={describeBrightness(level)} />)}
      </AdwToggleGroup>
    </AdwPreferencesGroup>
  );
}

function ColorRow({ title, color, onChoose }: { title: string; color: Color; onChoose: (color: Color) => void }) {
  return (
    <AdwActionRow
      title={title}
      suffix={(
        <GtkColorDialogButton
          accessibleLabel={title}
          valign={Gtk.Align.CENTER}
          dialog={<GtkColorDialog title={title} withAlpha={false} />}
          rgba={toRgba(color)}
          onNotifyRgba={(rgba) => {
            const chosen = rgba && toColor(rgba);
            if (chosen && chosen.join() !== color.join())
              onChoose(chosen);
          }}
        />
      )}
    />
  );
}

function EffectGroup({ aura }: { aura: Aura }) {
  const attempt = useAttempt();
  const { LedMode: modeId, LedModeData: data, SupportedBasicModes: modes } = useRemote(aura);

  if (modeId === undefined || !data || !modes?.length)
    return null;

  const mode = describeMode(modeId);
  const [, zone, first, second, speed, direction] = data;
  const change = (changes: Partial<{ first: Color; second: Color; speed: string; direction: string }>) => {
    const next = {
      first,
      second,
      speed,
      direction,
      ...changes,
    };
    const effect: EffectData = [
      modeId,
      zone,
      next.first,
      next.second,
      next.speed,
      next.direction,
    ];
    void attempt(() => aura.set('LedModeData', effect));
  };

  return (
    <AdwPreferencesGroup title="Lighting Effect">
      <ChoiceRow
        title="Effect"
        choices={modes.map(id => ({ value: id, label: describeMode(id).label }))}
        value={modeId}
        // Each effect keeps its own colors and speed in asusd, which come with it.
        onChoose={id => void attempt(() => aura.set('LedMode', id))}
      />
      {mode.colors > 0 && (
        <ColorRow
          title={mode.colors === 2
            ? 'First Color'
            : 'Color'}
          color={first}
          onChoose={color => change({ first: color })}
        />
      )}
      {mode.colors === 2 && (
        <ColorRow title="Second Color" color={second} onChoose={color => change({ second: color })} />
      )}
      {mode.hasSpeed && (
        <ChoiceRow
          title="Speed"
          choices={SPEEDS.map(({ id, label }) => ({ value: id as string, label }))}
          value={speed}
          onChoose={value => change({ speed: value })}
        />
      )}
      {mode.hasDirection && (
        <ChoiceRow
          title="Direction"
          choices={DIRECTIONS.map(({ id, label }) => ({ value: id as string, label }))}
          value={direction}
          onChoose={value => change({ direction: value })}
        />
      )}
    </AdwPreferencesGroup>
  );
}

function PowerGroups({ aura }: { aura: Aura }) {
  const attempt = useAttempt();
  const zones: readonly ZonePower[] = useRemote(aura).LedPower?.[0] ?? [];

  return zones.map(power => (
    <AdwPreferencesGroup
      key={power[0]}
      title={zones.length === 1
        ? 'Lighting'
        : `${describeZone(power[0])} Lighting`}
      description={`When the ${describeZone(power[0]).toLowerCase()} is lit`}
    >
      {ZONE_STATES.map(({ index, label }) => (
        <AdwSwitchRow
          key={index}
          title={label}
          active={power[index]}
          onNotifyActive={isOn => void attempt(() => aura.set('LedPower', [
            withZoneState(zones, power[0], index, isOn),
          ]))}
        />
      ))}
    </AdwPreferencesGroup>
  ));
}

export function KeyboardPage({ aura }: { aura: Aura }) {
  return (
    <Page>
      <BrightnessGroup aura={aura} />
      <EffectGroup aura={aura} />
      <PowerGroups aura={aura} />
    </Page>
  );
}
