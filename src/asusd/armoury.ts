import type { Snapshot } from '../dbus/remote-object.js';
import type { ARMOURY } from './interfaces.js';

export type AttributeSnapshot = Snapshot<typeof ARMOURY['properties']>;

export interface LimitInfo {
  readonly name: string;
  readonly title: string;
  readonly subtitle: string;
  readonly unit: string;
}

/** Limits of the processor and the whole laptop, which asusd keeps per mode and power source. */
export const CPU_LIMITS: readonly LimitInfo[] = [
  {
    name: 'ppt_pl1_spl',
    title: 'Sustained Limit',
    subtitle: 'Power the CPU can draw indefinitely',
    unit: 'W',
  },
  {
    name: 'ppt_pl2_sppt',
    title: 'Slow Boost Limit',
    subtitle: 'Power allowed for a few minutes',
    unit: 'W',
  },
  {
    name: 'ppt_pl3_fppt',
    title: 'Fast Boost Limit',
    subtitle: 'Power allowed for a few seconds',
    unit: 'W',
  },
  {
    name: 'ppt_fppt',
    title: 'Fast Boost Limit',
    subtitle: 'Power allowed for a few seconds',
    unit: 'W',
  },
  {
    name: 'ppt_apu_sppt',
    title: 'APU Boost Limit',
    subtitle: 'Slow boost limit of the APU alone',
    unit: 'W',
  },
  {
    name: 'ppt_platform_sppt',
    title: 'Platform Limit',
    subtitle: 'CPU and GPU together',
    unit: 'W',
  },
];

export const GPU_LIMITS: readonly LimitInfo[] = [
  {
    name: 'nv_tgp',
    title: 'Total Graphics Power',
    subtitle: 'Power the GPU can draw',
    unit: 'W',
  },
  {
    name: 'nv_dynamic_boost',
    title: 'Dynamic Boost',
    subtitle: 'Power moved from the CPU to the GPU',
    unit: 'W',
  },
  {
    name: 'nv_temp_target',
    title: 'Temperature Target',
    subtitle: 'The GPU slows down above it',
    unit: '°C',
  },
];

export interface Range {
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly value: number;
  readonly defaultValue: number | null;
}

/** The range of an attribute, or null when it has none to choose from. The firmware reports what it lacks as -1. */
export function rangeOf({ CurrentValue, DefaultValue, MaxValue, MinValue, ScalarIncrement }: AttributeSnapshot): Range | null {
  if (CurrentValue === undefined || MinValue === undefined || MaxValue === undefined)
    return null;
  if (MinValue < 0 || MaxValue <= MinValue)
    return null;
  return {
    min: MinValue,
    max: MaxValue,
    step: Math.max(ScalarIncrement ?? 1, 1),
    value: CurrentValue,
    defaultValue: DefaultValue !== undefined && DefaultValue >= 0
      ? DefaultValue
      : null,
  };
}

/** Whether an attribute is an on/off switch. */
export function isToggle({ CurrentValue, PossibleValues }: AttributeSnapshot): boolean {
  if (CurrentValue === undefined || CurrentValue < 0)
    return false;
  return !PossibleValues?.length || (PossibleValues.length === 2 && PossibleValues.includes(0) && PossibleValues.includes(1));
}
