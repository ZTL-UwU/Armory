export const ASUSD_NAME = 'xyz.ljones.Asusd';

export const PLATFORM = {
  name: 'xyz.ljones.Platform',
  properties: {
    ChangePlatformProfileOnAc: 'b',
    ChangePlatformProfileOnBattery: 'b',
    ChargeControlEndThreshold: 'y',
    DisableNvidiaPowerdOnBattery: 'b',
    EnablePptGroup: 'b',
    PlatformProfile: 'u',
    PlatformProfileChoices: 'au',
    PlatformProfileLinkedEpp: 'b',
    PlatformProfileOnAc: 'u',
    PlatformProfileOnBattery: 'u',
    ProfileBalancedEpp: 'u',
    ProfilePerformanceEpp: 'u',
    ProfileQuietEpp: 'u',
    Version: 's',
  },
} as const;

/** Has methods only, and reports no changes. */
export const FAN_CURVES = {
  name: 'xyz.ljones.FanCurves',
  properties: {},
} as const;

export const ARMOURY = {
  name: 'xyz.ljones.AsusArmoury',
  properties: {
    CurrentValue: 'i',
    DefaultValue: 'i',
    MaxValue: 'i',
    MinValue: 'i',
    PossibleValues: 'ai',
    QueuedGpuValue: 'i',
    ScalarIncrement: 'i',
  },
} as const;

export const AURA = {
  name: 'xyz.ljones.Aura',
  properties: {
    Brightness: 'u',
    LedMode: 'u',
    LedModeData: '(uu(yyy)(yyy)ss)',
    LedPower: '(a(ubbbb))',
    SupportedBasicModes: 'au',
    SupportedBrightness: 'au',
  },
} as const;

export const SLASH = {
  name: 'xyz.ljones.Slash',
  properties: {
    Brightness: 'y',
    Enabled: 'b',
    Interval: 'y',
    Mode: 'y',
    ShowBatteryWarning: 'b',
    ShowOnBattery: 'b',
    ShowOnBoot: 'b',
    ShowOnLidClosed: 'b',
    ShowOnShutdown: 'b',
    ShowOnSleep: 'b',
  },
} as const;
