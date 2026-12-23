import * as Gtk from '@gtkx/gi/gtk';
import { AdwActionRow } from '@gtkx/jsx/adw';
import { GtkAdjustment, GtkLabel, GtkScale } from '@gtkx/jsx/gtk';
import { useDraft } from '../hooks/use-draft.js';

export interface SliderRowProps {
  readonly title: string;
  readonly subtitle?: string | undefined;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step?: number;
  /** Values drawn as marks along the slider. */
  readonly marks?: readonly number[];
  readonly format: (value: number) => string;
  readonly sensitive?: boolean;
  /** Runs once the user pauses, not for every value the slider passes. */
  readonly onCommit: (value: number) => void;
}

export function SliderRow({
  title,
  subtitle = '',
  value,
  min,
  max,
  step = 1,
  marks = [],
  format,
  sensitive = true,
  onCommit,
}: SliderRowProps) {
  const [shown, change] = useDraft(value, onCommit);

  const handleChange = (raw: number) => {
    const next = Math.min(min + Math.round((raw - min) / step) * step, max);
    if (next !== shown)
      change(next);
  };

  return (
    <AdwActionRow
      title={title}
      subtitle={subtitle}
      sensitive={sensitive}
      suffix={(
        <>
          <GtkScale
            accessibleLabel={title}
            accessibleValueText={format(shown)}
            widthRequest={160}
            valign={Gtk.Align.CENTER}
            marks={marks.map(mark => ({ value: mark, position: Gtk.PositionType.BOTTOM }))}
            adjustment={(
              <GtkAdjustment
                lower={min}
                upper={max}
                stepIncrement={step}
                pageIncrement={step * 5}
                value={shown}
                onValueChanged={adjustment => handleChange(adjustment.getValue())}
              />
            )}
          />
          <GtkLabel
            label={format(shown)}
            cssClasses={['numeric', 'dim-label']}
            widthChars={6}
            xalign={1}
          />
        </>
      )}
    />
  );
}
