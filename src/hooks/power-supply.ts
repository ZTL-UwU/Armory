import type { PowerSupply } from '../system/battery.js';
import { createContext, use } from 'react';
import { useRemote } from './use-remote.js';

export const PowerSupplyContext = createContext<PowerSupply | null>(null);

export const useBattery = () => use(PowerSupplyContext)?.battery ?? null;

/** Whether the laptop runs on its battery, or null until that is known. */
export function useIsOnBattery(): boolean | null {
  return useRemote(use(PowerSupplyContext)?.upower).OnBattery ?? null;
}
