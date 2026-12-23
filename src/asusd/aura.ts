import type { Snapshot } from '../dbus/remote-object.js';
import type { AURA } from './interfaces.js';

export type AuraSnapshot = Snapshot<typeof AURA['properties']>;

/** Red, green and blue from 0 to 255. */
export type Color = [number, number, number];

/** Mode, zone, first and second color, speed and direction. */
export type EffectData = [number, number, Color, Color, string, string];

/** Zone, then whether it is lit while the laptop boots, is awake, sleeps and shuts down. */
export type ZonePower = [number, boolean, boolean, boolean, boolean];

export interface AuraMode {
  readonly id: number;
  readonly label: string;
  readonly colors: 0 | 1 | 2;
  readonly hasSpeed?: boolean;
  readonly hasDirection?: boolean;
}

export const AURA_MODES: readonly AuraMode[] = [
  { id: 0, label: 'Static', colors: 1 },
  {
    id: 1,
    label: 'Breathe',
    colors: 2,
    hasSpeed: true,
  },
  {
    id: 2,
    label: 'Color cycle',
    colors: 0,
    hasSpeed: true,
  },
  {
    id: 3,
    label: 'Rainbow wave',
    colors: 0,
    hasSpeed: true,
    hasDirection: true,
  },
  {
    id: 4,
    label: 'Stars',
    colors: 2,
    hasSpeed: true,
  },
  {
    id: 5,
    label: 'Rain',
    colors: 0,
    hasSpeed: true,
  },
  {
    id: 6,
    label: 'Highlight',
    colors: 1,
    hasSpeed: true,
  },
  {
    id: 7,
    label: 'Laser',
    colors: 1,
    hasSpeed: true,
  },
  {
    id: 8,
    label: 'Ripple',
    colors: 1,
    hasSpeed: true,
  },
  { id: 10, label: 'Pulse', colors: 1 },
  { id: 11, label: 'Comet', colors: 1 },
  { id: 12, label: 'Flash', colors: 1 },
];

export function describeMode(id: number): AuraMode {
  return AURA_MODES.find(mode => mode.id === id) ?? { id, label: `Effect ${id}`, colors: 1 };
}

export const SPEEDS = [
  { id: 'Low', label: 'Slow' },
  { id: 'Med', label: 'Medium' },
  { id: 'High', label: 'Fast' },
] as const;

export const DIRECTIONS = [
  { id: 'Right', label: 'Right' },
  { id: 'Left', label: 'Left' },
  { id: 'Up', label: 'Up' },
  { id: 'Down', label: 'Down' },
] as const;

const BRIGHTNESS_LABELS = ['Off', 'Low', 'Medium', 'High'];

export const describeBrightness = (level: number): string => BRIGHTNESS_LABELS[level] ?? String(level);

const ZONES = [
  'Lid logo',
  'Keyboard',
  'Light bar',
  'Lid edges',
  'Rear glow',
  'Keyboard and light bar',
  'Joystick rings',
];

export const describeZone = (zone: number): string => ZONES[zone] ?? `Zone ${zone}`;

export const ZONE_STATES = [
  { index: 1, label: 'While Starting Up' },
  { index: 2, label: 'While in Use' },
  { index: 3, label: 'While Asleep' },
  { index: 4, label: 'While Shutting Down' },
] as const;

export type ZoneStateIndex = typeof ZONE_STATES[number]['index'];

/** The lighting power setting with one state of one zone changed. */
export function withZoneState(zones: readonly ZonePower[], zone: number, state: ZoneStateIndex, isOn: boolean): ZonePower[] {
  return zones.map((power) => {
    if (power[0] !== zone)
      return power;
    const changed: ZonePower = [...power];
    changed[state] = isOn;
    return changed;
  });
}
