import type { Readings } from '../system/sensors.js';
import { createContext, use, useEffect, useState } from 'react';
import { Sensors } from '../system/sensors.js';

const INTERVAL = 2000;

/** Whether the user can see the window. Sensors rest while they cannot. */
export const WindowShownContext = createContext(true);

/** Sensor readings, renewed every two seconds. */
export function useReadings(): Readings | null {
  const isShown = use(WindowShownContext);
  const [sensors] = useState(() => new Sensors());
  const [readings, setReadings] = useState<Readings | null>(null);

  useEffect(() => {
    if (!isShown)
      return;
    let timer: NodeJS.Timeout | undefined;
    let isCancelled = false;

    const poll = async () => {
      const next = await sensors.read();
      if (isCancelled)
        return;
      setReadings(next);
      timer = setTimeout(() => void poll(), INTERVAL);
    };
    void poll();

    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [isShown, sensors]);

  return readings;
}
