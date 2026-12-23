export const SLASH_MODES = [
  { id: 0x06, label: 'Static' },
  { id: 0x10, label: 'Bounce' },
  { id: 0x12, label: 'Slash' },
  { id: 0x13, label: 'Loading' },
  { id: 0x1D, label: 'Bit stream' },
  { id: 0x1A, label: 'Transmission' },
  { id: 0x19, label: 'Flow' },
  { id: 0x25, label: 'Flux' },
  { id: 0x24, label: 'Phantom' },
  { id: 0x26, label: 'Spectrum' },
  { id: 0x32, label: 'Hazard' },
  { id: 0x33, label: 'Interfacing' },
  { id: 0x34, label: 'Ramp' },
  { id: 0x42, label: 'Game over' },
  { id: 0x43, label: 'Start' },
  { id: 0x44, label: 'Buzzer' },
] as const;

export const MAX_SLASH_INTERVAL = 5;

/** When the light bar plays its animation, by the property that controls it. */
export const SLASH_EVENTS = [
  { property: 'ShowOnBoot', label: 'While Starting Up' },
  { property: 'ShowOnShutdown', label: 'While Shutting Down' },
  { property: 'ShowOnSleep', label: 'While Asleep' },
  { property: 'ShowOnLidClosed', label: 'With the Lid Closed' },
  { property: 'ShowOnBattery', label: 'On Battery Power' },
  { property: 'ShowBatteryWarning', label: 'Low Battery Warning' },
] as const;
