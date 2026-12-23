import type * as AdwTypes from '@gtkx/gi/adw';
import type { AsusdState } from './asusd/client.js';
import { ToastOverlay } from '@gtkx/components';
import * as Adw from '@gtkx/gi/adw';
import {
  AdwApplicationWindow,
  AdwBreakpoint,
  AdwHeaderBar,
  AdwSpinner,
  AdwStatusPage,
  AdwToolbarView,
} from '@gtkx/jsx/adw';
import { GSimpleAction } from '@gtkx/jsx/gio';
import { quit, useBindSetting, useSetting } from '@gtkx/react';
import { useState } from 'react';
import schema from '../data/dev.ztluwu.armory.gschema.xml';
import { KeyboardAutomation, RefreshRateAutomation } from './automation.js';
import { AboutDialog, ShortcutsDialog } from './dialogs.js';
import { DevicesContext, useAsusd } from './hooks/asusd.js';
import { useAttempt } from './hooks/use-attempt.js';
import { WindowShownContext } from './hooks/use-readings.js';
import { MainMenu, Navigation } from './navigation.js';

const NARROW = Adw.BreakpointCondition.parse('max-width: 720sp');

type OpenDialog = 'about' | 'shortcuts' | null;

function Content({ state, isNarrow }: { state: AsusdState; isNarrow: boolean }) {
  if (state.status === 'ready') {
    return (
      <DevicesContext value={state.devices}>
        <Navigation devices={state.devices} isNarrow={isNarrow} />
      </DevicesContext>
    );
  }

  return (
    <AdwToolbarView top={<AdwHeaderBar end={<MainMenu />} />}>
      {state.status === 'connecting'
        ? <AdwSpinner accessibleLabel="Connecting to asusd" />
        : (
            <AdwStatusPage
              iconName="computer-fail-symbolic"
              title="Cannot Reach asusd"
              description={`${state.reason}\n\nInstall asusctl and start its service with “systemctl start asusd”. Armory connects as soon as it runs.`}
            />
          )}
    </AdwToolbarView>
  );
}

export interface MainWindowProps {
  readonly isVisible: boolean;
  readonly onHide: () => void;
}

export function MainWindow({ isVisible, onHide }: MainWindowProps) {
  const [window, setWindow] = useState<AdwTypes.ApplicationWindow | null>(null);
  const [isNarrow, setIsNarrow] = useState(false);
  const [isSuspended, setIsSuspended] = useState(false);
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [runsInBackground] = useSetting(schema, 'run-in-background');
  const attempt = useAttempt();
  const asusd = useAsusd();

  useBindSetting({
    schema,
    key: 'window-width',
    object: window,
    property: 'defaultWidth',
  });
  useBindSetting({
    schema,
    key: 'window-height',
    object: window,
    property: 'defaultHeight',
  });

  const close = () => runsInBackground
    ? onHide()
    : quit();

  const enterNextMode = () => {
    if (asusd.status !== 'ready')
      return;
    const { platform } = asusd.devices;
    void attempt(async () => {
      await platform.call('NextPlatformProfile');
      await platform.refresh();
    });
  };

  return (
    <AdwApplicationWindow
      ref={setWindow}
      title="Armory"
      visible={isVisible}
      widthRequest={360}
      heightRequest={360}
      onCloseRequest={() => {
        close();
      }}
      onNotifySuspended={setIsSuspended}
      breakpoints={(
        <AdwBreakpoint
          condition={NARROW}
          onApply={() => setIsNarrow(true)}
          onUnapply={() => setIsNarrow(false)}
        />
      )}
      actions={(
        <>
          <GSimpleAction name="about" onActivate={() => setDialog('about')} />
          <GSimpleAction name="shortcuts" onActivate={() => setDialog('shortcuts')} />
          <GSimpleAction name="close" onActivate={close} />
          <GSimpleAction name="next-mode" enabled={asusd.status === 'ready'} onActivate={enterNextMode} />
        </>
      )}
    >
      <WindowShownContext value={isVisible && !isSuspended}>
        <ToastOverlay>
          <Content state={asusd} isNarrow={isNarrow} />
        </ToastOverlay>
      </WindowShownContext>
      <RefreshRateAutomation />
      {asusd.status === 'ready' && asusd.devices.aura && <KeyboardAutomation aura={asusd.devices.aura} />}
      {dialog === 'about' && <AboutDialog onClose={() => setDialog(null)} />}
      {dialog === 'shortcuts' && <ShortcutsDialog onClose={() => setDialog(null)} />}
    </AdwApplicationWindow>
  );
}
