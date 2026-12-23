import type { PanelDisplay } from '../system/display.js';
import { createContext, use, useSyncExternalStore } from 'react';

export const PanelDisplayContext = createContext<PanelDisplay | null>(null);

/** The built-in panel, and its modes when the compositor lets the app change them. */
export function usePanelDisplay() {
  const panel = use(PanelDisplayContext);
  if (!panel)
    throw new Error('usePanelDisplay needs a PanelDisplayContext above it.');
  return {
    panel,
    modes: useSyncExternalStore(panel.subscribe, panel.getSnapshot),
  };
}
