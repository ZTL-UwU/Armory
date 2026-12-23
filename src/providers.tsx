import type { ReactNode } from 'react';
import type { PowerSupply } from './system/battery.js';
import { useEffect, useState } from 'react';
import { PanelDisplayContext } from './hooks/panel-display.js';
import { PowerSupplyContext } from './hooks/power-supply.js';
import { closePowerSupply, openPowerSupply } from './system/battery.js';
import { PanelDisplay } from './system/display.js';

export function PowerSupplyProvider({ children }: { children: ReactNode }) {
  const [supply, setSupply] = useState<PowerSupply | null>(null);

  useEffect(() => {
    let isCancelled = false;
    let opened: PowerSupply | null = null;

    const open = async () => {
      const result = await openPowerSupply();
      if (isCancelled) {
        closePowerSupply(result);
        return;
      }
      opened = result;
      setSupply(result);
    };
    // Without UPower the app has no battery readings and treats the laptop as plugged in.
    open().catch(() => {});

    return () => {
      isCancelled = true;
      if (opened)
        closePowerSupply(opened);
    };
  }, []);

  return <PowerSupplyContext value={supply}>{children}</PowerSupplyContext>;
}

export function PanelDisplayProvider({ children }: { children: ReactNode }) {
  const [panel] = useState(() => new PanelDisplay());

  useEffect(() => {
    // Without a session bus there is no compositor to ask, and the display settings stay hidden.
    panel.start().catch(() => {});
    return () => panel.stop();
  }, [panel]);

  return <PanelDisplayContext value={panel}>{children}</PanelDisplayContext>;
}
