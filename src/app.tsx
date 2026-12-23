import { ToastProvider } from '@gtkx/components';
import { AdwApplication } from '@gtkx/jsx/adw';
import { GSimpleAction } from '@gtkx/jsx/gio';
import { quit, SettingsProvider } from '@gtkx/react';
import { useState } from 'react';
import schema from '../data/dev.ztluwu.armory.gschema.xml';
import { PanelDisplayProvider, PowerSupplyProvider } from './providers.js';
import { ACCELERATORS } from './shortcuts.js';
import { MainWindow } from './window.js';

const ACTION_ACCELS = [
  {
    detailedActionName: 'app.quit',
    accels: [ACCELERATORS.quit],
  },
  {
    detailedActionName: 'win.close',
    accels: [ACCELERATORS.close],
  },
  {
    detailedActionName: 'win.shortcuts',
    accels: [ACCELERATORS.shortcuts],
  },
  {
    detailedActionName: 'win.next-mode',
    accels: [ACCELERATORS.nextMode],
  },
];

export function App() {
  const [isWindowVisible, setIsWindowVisible] = useState(true);

  return (
    <AdwApplication
      actionAccels={ACTION_ACCELS}
      actions={<GSimpleAction name="quit" onActivate={quit} />}
      // Launching the app again brings back a window that was closed to the background.
      onActivate={(application) => {
        setIsWindowVisible(true);
        application.getActiveWindow()?.present();
      }}
    >
      <SettingsProvider schema={schema}>
        <PowerSupplyProvider>
          <PanelDisplayProvider>
            <ToastProvider>
              <MainWindow isVisible={isWindowVisible} onHide={() => setIsWindowVisible(false)} />
            </ToastProvider>
          </PanelDisplayProvider>
        </PowerSupplyProvider>
      </SettingsProvider>
    </AdwApplication>
  );
}
