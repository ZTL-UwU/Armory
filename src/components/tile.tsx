import { css, cx } from '@gtkx/css';
import * as Gtk from '@gtkx/gi/gtk';
import { GtkBox, GtkLabel } from '@gtkx/jsx/gtk';

const tile = css`
  padding: 12px 16px;
`;

/** A card showing one reading. */
export function Tile({ title, value, detail = '' }: { title: string; value: string; detail?: string }) {
  return (
    <GtkBox
      orientation={Gtk.Orientation.VERTICAL}
      spacing={2}
      cssClasses={cx('card', tile)}
      accessibleRole={Gtk.AccessibleRole.GROUP}
      accessibleLabel={`${title}: ${value}`}
    >
      <GtkLabel label={title} xalign={0} cssClasses={['caption-heading', 'dim-label']} />
      <GtkLabel label={value} xalign={0} cssClasses={['title-2', 'numeric']} />
      <GtkLabel label={detail} xalign={0} cssClasses={['caption', 'dim-label']} />
    </GtkBox>
  );
}
