import type { Snapshot } from '../dbus/remote-object.js';
import type { Platform } from './client.js';
import type { PLATFORM } from './interfaces.js';

export const Profile = {
  Balanced: 0,
  Performance: 1,
  Quiet: 2,
  LowPower: 3,
  Custom: 4,
} as const;

export interface ProfileInfo {
  readonly label: string;
  readonly iconName: string;
  readonly description: string;
}

const PROFILES: Record<number, ProfileInfo> = {
  [Profile.LowPower]: {
    label: 'Low Power',
    iconName: 'power-profile-power-saver-symbolic',
    description: 'Longest battery life',
  },
  [Profile.Quiet]: {
    label: 'Quiet',
    iconName: 'power-profile-power-saver-symbolic',
    description: 'Slower fans and lower power limits',
  },
  [Profile.Balanced]: {
    label: 'Balanced',
    iconName: 'power-profile-balanced-symbolic',
    description: 'Everyday performance and noise',
  },
  [Profile.Performance]: {
    label: 'Performance',
    iconName: 'power-profile-performance-symbolic',
    description: 'Highest power limits and faster fans',
  },
  [Profile.Custom]: {
    label: 'Custom',
    iconName: 'power-profile-balanced-symbolic',
    description: 'Limits set by another application',
  },
};

/** The order modes are offered in, from the slowest to the fastest. */
const PROFILE_ORDER: readonly number[] = [
  Profile.LowPower,
  Profile.Quiet,
  Profile.Balanced,
  Profile.Performance,
];

export function describeProfile(profile: number): ProfileInfo {
  return PROFILES[profile] ?? {
    label: `Mode ${profile}`,
    iconName: 'power-profile-balanced-symbolic',
    description: 'A mode Armory does not know',
  };
}

export function sortProfiles(choices: readonly number[]): number[] {
  return PROFILE_ORDER.filter(profile => choices.includes(profile));
}

/** Values of the kernel's energy performance preference, from the fastest to the most frugal. */
export const EPP_OPTIONS = [
  { value: 1, label: 'Performance' },
  { value: 2, label: 'Balance performance' },
  { value: 0, label: 'Default' },
  { value: 3, label: 'Balance power' },
  { value: 4, label: 'Power saving' },
] as const;

export type EppProperty = 'ProfileBalancedEpp' | 'ProfilePerformanceEpp' | 'ProfileQuietEpp';

/** The property holding the preference asusd applies with a mode. Low power shares the one of quiet. */
export function eppProperty(profile: number): EppProperty | null {
  switch (profile) {
    case Profile.Balanced: return 'ProfileBalancedEpp';
    case Profile.Performance: return 'ProfilePerformanceEpp';
    case Profile.Quiet:
    case Profile.LowPower: return 'ProfileQuietEpp';
    default: return null;
  }
}

export type PowerSource = 'ac' | 'battery';

/**
 * Chooses the mode to enter on a power source.
 *
 * asusd also enters the mode at once, which is only right for the source in use, so the current mode is put back when
 * it was the other one.
 */
export async function setProfileForSource(
  platform: Platform,
  source: PowerSource,
  profile: number,
  activeSource: PowerSource,
): Promise<void> {
  const current = platform.getSnapshot().PlatformProfile;
  await platform.set(source === 'ac'
    ? 'PlatformProfileOnAc'
    : 'PlatformProfileOnBattery', profile);
  if (source !== activeSource && current !== undefined && current !== profile)
    await platform.set('PlatformProfile', current);
}

export type PlatformSnapshot = Snapshot<typeof PLATFORM['properties']>;
