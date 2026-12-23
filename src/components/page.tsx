import type { ReactNode } from 'react';
import * as Gtk from '@gtkx/gi/gtk';
import { AdwClamp, AdwHeaderBar, AdwToolbarView } from '@gtkx/jsx/adw';
import { GtkBox, GtkScrolledWindow } from '@gtkx/jsx/gtk';

/** A page of the window: a header bar over a scrolling column of preference groups. */
export function Page({ banner, children }: { banner?: ReactNode; children: ReactNode }) {
  return (
    <AdwToolbarView top={(
      <>
        <AdwHeaderBar />
        {banner}
      </>
    )}
    >
      <GtkScrolledWindow hscrollbarPolicy={Gtk.PolicyType.NEVER} vexpand>
        <AdwClamp maximumSize={680} tighteningThreshold={480}>
          <GtkBox
            orientation={Gtk.Orientation.VERTICAL}
            spacing={24}
            marginTop={24}
            marginBottom={32}
            marginStart={12}
            marginEnd={12}
          >
            {children}
          </GtkBox>
        </AdwClamp>
      </GtkScrolledWindow>
    </AdwToolbarView>
  );
}
