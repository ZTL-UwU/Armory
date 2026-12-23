import type { ReactNode } from 'react';
import type { Devices } from './asusd/client.js';
import * as Adw from '@gtkx/gi/adw';
import {
  AdwHeaderBar,
  AdwNavigationPage,
  AdwNavigationSplitView,
  AdwSidebar,
  AdwSidebarItem,
  AdwSidebarSection,
  AdwToolbarView,
} from '@gtkx/jsx/adw';
import { GMenu } from '@gtkx/jsx/gio';
import { GtkMenuButton } from '@gtkx/jsx/gtk';
import { useState } from 'react';
import { AutomationPage } from './pages/automation.js';
import { BatteryPage } from './pages/battery.js';
import { FansPage } from './pages/fans.js';
import { GraphicsPage } from './pages/graphics.js';
import { KeyboardPage } from './pages/keyboard.js';
import { LightBarPage } from './pages/light-bar.js';
import { OverviewPage } from './pages/overview.js';

interface PageInfo {
  readonly id: string;
  readonly title: string;
  readonly iconName: string;
  readonly content: ReactNode;
}

/** The pages this laptop has something to show on. */
function pagesFor({ aura, slash }: Devices): PageInfo[] {
  return [
    {
      id: 'overview',
      title: 'Overview',
      iconName: 'go-home-symbolic',
      content: <OverviewPage />,
    },
    {
      id: 'fans',
      title: 'Fans & Power',
      iconName: 'power-profile-performance-symbolic',
      content: <FansPage />,
    },
    {
      id: 'graphics',
      title: 'Graphics & Display',
      iconName: 'video-display-symbolic',
      content: <GraphicsPage />,
    },
    {
      id: 'battery',
      title: 'Battery',
      iconName: 'battery-good-symbolic',
      content: <BatteryPage />,
    },
    ...aura
      ? [
          {
            id: 'keyboard',
            title: 'Keyboard',
            iconName: 'input-keyboard-symbolic',
            content: <KeyboardPage aura={aura} />,
          },
        ]
      : [],
    ...slash
      ? [
          {
            id: 'light-bar',
            title: 'Light Bar',
            iconName: 'display-brightness-symbolic',
            content: <LightBarPage slash={slash} />,
          },
        ]
      : [],
    {
      id: 'automation',
      title: 'Automation',
      iconName: 'system-run-symbolic',
      content: <AutomationPage />,
    },
  ];
}

export function MainMenu() {
  return (
    <GtkMenuButton
      primary
      iconName="open-menu-symbolic"
      tooltipText="Main Menu"
      menuModel={(
        <GMenu
          items={[
            {
              section: [
                { label: 'Keyboard Shortcuts', action: 'win.shortcuts' },
                { label: 'About Armory', action: 'win.about' },
              ],
            },
            {
              section: [
                { label: 'Quit', action: 'app.quit' },
              ],
            },
          ]}
        />
      )}
    />
  );
}

export interface NavigationProps {
  readonly devices: Devices;
  readonly isNarrow: boolean;
}

export function Navigation({ devices, isNarrow }: NavigationProps) {
  const pages = pagesFor(devices);
  const [pageId, setPageId] = useState('overview');
  const [isContentShown, setIsContentShown] = useState(false);
  const page = pages.find(({ id }) => id === pageId) ?? pages[0]!;

  const open = (index: number) => {
    const chosen = pages[index];
    if (chosen)
      setPageId(chosen.id);
    setIsContentShown(true);
  };

  return (
    <AdwNavigationSplitView
      collapsed={isNarrow}
      showContent={isContentShown}
      onNotifyShowContent={setIsContentShown}
      sidebar={(
        <AdwNavigationPage title="Armory" tag="sidebar">
          <AdwToolbarView top={<AdwHeaderBar end={<MainMenu />} />}>
            <AdwSidebar
              mode={isNarrow ? Adw.SidebarMode.PAGE : Adw.SidebarMode.SIDEBAR}
              selected={pages.indexOf(page)}
              onActivated={open}
            >
              <AdwSidebarSection>
                {pages.map(({ id, title, iconName }) => <AdwSidebarItem key={id} title={title} iconName={iconName} />)}
              </AdwSidebarSection>
            </AdwSidebar>
          </AdwToolbarView>
        </AdwNavigationPage>
      )}
    >
      <AdwNavigationPage key={page.id} title={page.title} tag="content">
        {page.content}
      </AdwNavigationPage>
    </AdwNavigationSplitView>
  );
}
