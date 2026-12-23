import type { Aura } from './asusd/client.js';
import { useSetting } from '@gtkx/react';
import { useEffect, useEffectEvent, useRef } from 'react';
import schema from '../data/dev.ztluwu.armory.gschema.xml';
import { usePanelDisplay } from './hooks/panel-display.js';
import { useIsOnBattery } from './hooks/power-supply.js';
import { useAttempt } from './hooks/use-attempt.js';
import { automaticRate } from './system/display.js';

/** Sets the refresh rate for the power source, and again after a monitor comes or goes, which resets it. */
export function RefreshRateAutomation() {
  const { panel, modes } = usePanelDisplay();
  const [isAutomatic] = useSetting(schema, 'automatic-refresh-rate');
  const isOnBattery = useIsOnBattery();
  const attempt = useAttempt();
  const monitors = modes?.monitors;

  const apply = useEffectEvent((onBattery: boolean) => {
    const rate = modes && automaticRate(modes.rates, onBattery);
    if (rate && rate !== modes.currentRate)
      void attempt(() => panel.setRate(rate));
  });

  useEffect(() => {
    if (isAutomatic && isOnBattery !== null && monitors !== undefined)
      apply(isOnBattery);
  }, [isAutomatic, isOnBattery, monitors]);

  return null;
}

/** Sets the keyboard brightness when the charger is connected or disconnected, and otherwise leaves it to the user. */
export function KeyboardAutomation({ aura }: { aura: Aura }) {
  const [onAc] = useSetting(schema, 'keyboard-brightness-ac');
  const [onBattery] = useSetting(schema, 'keyboard-brightness-battery');
  const isOnBattery = useIsOnBattery();
  const previousRef = useRef<boolean | null>(null);
  const attempt = useAttempt();

  const apply = useEffectEvent((level: number) => {
    if (level >= 0)
      void attempt(() => aura.set('Brightness', level));
  });

  useEffect(() => {
    const wasOnBattery = previousRef.current;
    previousRef.current = isOnBattery;
    if (wasOnBattery !== null && isOnBattery !== null && wasOnBattery !== isOnBattery)
      apply(isOnBattery ? onBattery : onAc);
  }, [isOnBattery, onAc, onBattery]);

  return null;
}
