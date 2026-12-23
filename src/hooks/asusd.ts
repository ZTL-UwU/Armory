import type { AsusdState, Devices } from '../asusd/client.js';
import { createContext, use, useEffect, useState, useSyncExternalStore } from 'react';
import { AsusdClient } from '../asusd/client.js';

export const DevicesContext = createContext<Devices | null>(null);

/** Connects to asusd for as long as the component is mounted. */
export function useAsusd(): AsusdState {
  const [client] = useState(() => new AsusdClient());

  useEffect(() => {
    void client.start();
    return () => client.stop();
  }, [client]);

  return useSyncExternalStore(client.subscribe, client.getSnapshot);
}

export function useDevices(): Devices {
  const devices = use(DevicesContext);
  if (!devices)
    throw new Error('useDevices needs a DevicesContext above it.');
  return devices;
}
