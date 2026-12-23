import type { Snapshot } from '../dbus/remote-object.js';
import * as Gio from '@gtkx/gi/gio';
import { RemoteObject } from '../dbus/remote-object.js';

const UPOWER_NAME = 'org.freedesktop.UPower';
const UPOWER_PATH = '/org/freedesktop/UPower';

const UPOWER = {
  name: 'org.freedesktop.UPower',
  properties: { OnBattery: 'b' },
} as const;

const BATTERY = {
  name: 'org.freedesktop.UPower.Device',
  properties: {
    Capacity: 'd',
    ChargeCycles: 'i',
    Energy: 'd',
    EnergyFull: 'd',
    EnergyFullDesign: 'd',
    EnergyRate: 'd',
    Percentage: 'd',
    PowerSupply: 'b',
    State: 'u',
    TimeToEmpty: 'x',
    TimeToFull: 'x',
    Type: 'u',
  },
} as const;

const BATTERY_TYPE = 2;

export type Battery = RemoteObject<typeof BATTERY['properties']>;
export type BatterySnapshot = Snapshot<typeof BATTERY['properties']>;

export interface PowerSupply {
  readonly upower: RemoteObject<typeof UPOWER['properties']>;
  readonly battery: Battery | null;
}

export async function openPowerSupply(): Promise<PowerSupply> {
  const connection = await Gio.busGet(Gio.BusType.SYSTEM);
  const upower = await RemoteObject.open(connection, UPOWER_NAME, UPOWER_PATH, UPOWER);
  return { upower, battery: await findBattery(upower) };
}

export function closePowerSupply({ upower, battery }: PowerSupply): void {
  upower.dispose();
  battery?.dispose();
}

async function findBattery(upower: PowerSupply['upower']): Promise<Battery | null> {
  const [paths] = await upower.call<'(ao)'>('EnumerateDevices');
  for (const path of paths) {
    const device = await RemoteObject.open(upower.connection, UPOWER_NAME, path, BATTERY);
    const { Type, PowerSupply: suppliesLaptop } = device.getSnapshot();
    if (Type === BATTERY_TYPE && suppliesLaptop)
      return device;
    device.dispose();
  }
  return null;
}

/** Values of the `State` property. */
const STATES: Record<number, string> = {
  1: 'Charging',
  2: 'Discharging',
  3: 'Empty',
  4: 'Fully charged',
  5: 'Not charging',
  6: 'Discharging',
};

export function describeBatteryState(battery: BatterySnapshot): string {
  const state = STATES[battery.State ?? 0] ?? 'Unknown';
  const seconds = Number(battery.State === 1
    ? battery.TimeToFull ?? 0
    : battery.TimeToEmpty ?? 0);
  if (seconds <= 0)
    return state;
  return `${state}, ${formatDuration(seconds)} ${battery.State === 1
    ? 'until full'
    : 'left'}`;
}

export function formatDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (hours === 0)
    return `${minutes} min`;
  return minutes % 60 === 0
    ? `${hours} h`
    : `${hours} h ${minutes % 60} min`;
}

/** Watts flowing out of the battery, negative while it charges. */
export function batteryDraw({ EnergyRate, State }: BatterySnapshot): number | null {
  if (EnergyRate === undefined)
    return null;
  return State === 1
    ? -EnergyRate
    : EnergyRate;
}
