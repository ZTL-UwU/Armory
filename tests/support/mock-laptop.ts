import type { RawCurve } from '../../src/asusd/fan-curves.js';
import type { MockInterface } from './mock-object.js';
import process from 'node:process';
import * as Gio from '@gtkx/gi/gio';
import { Variant } from '@gtkx/gi/glib';
import { ARMOURY, ASUSD_NAME, AURA, FAN_CURVES, PLATFORM, SLASH } from '../../src/asusd/interfaces.js';
import { MockObject } from './mock-object.js';

const temperatures = [47, 62, 65, 68, 70, 72, 74, 76];

function curvesFor(offset: number): RawCurve[] {
  const curve = (fan: string, speeds: number[]) =>
    [
      fan,
      speeds.map(speed => Math.min(speed + offset, 255)),
      [...temperatures],
      false,
    ] as unknown as RawCurve;
  return [
    curve('CPU', [12, 43, 48, 58, 68, 94, 114, 140]),
    curve('GPU', [28, 53, 66, 76, 86, 107, 135, 160]),
    curve('MID', [2, 51, 58, 58, 94, 130, 188, 200]),
  ];
}

function range(value: number, min: number, max: number) {
  return {
    CurrentValue: value,
    DefaultValue: max,
    MinValue: min,
    MaxValue: max,
    ScalarIncrement: 1,
    PossibleValues: [],
    QueuedGpuValue: -1,
  };
}
function toggle(value: number) {
  return {
    CurrentValue: value,
    DefaultValue: -1,
    MinValue: -1,
    MaxValue: -1,
    ScalarIncrement: -1,
    PossibleValues: [0, 1],
    QueuedGpuValue: -1,
  };
}

const GPU_ATTRIBUTES = ['dgpu_disable', 'gpu_mux_mode'];

function mode(rate: number, isCurrent: boolean, isVariable = false) {
  return [
    `2880x1800@${rate}${isVariable ? '+vrr' : ''}`,
    2880,
    1800,
    rate + 0.0003,
    1.5,
    [1, 1.5, 2],
    {
      ...isCurrent
        ? {
            'is-current': new Variant('b', true),
          }
        : {},
      ...isVariable
        ? {
            'refresh-rate-mode': new Variant('s', 'variable'),
          }
        : {},
    },
  ];
}

/**
 * The services of a Zephyrus G14 on the test's private bus: asusd with its quirks, UPower, and GNOME's display
 * configuration.
 */
export class MockLaptop {
  readonly platform: MockObject;
  readonly aura: MockObject;
  readonly slash: MockObject;
  readonly upower: MockObject;
  readonly battery: MockObject;
  readonly armoury: Record<string, MockObject>;
  readonly display: MockObject;
  /** Curves by mode. */
  readonly curves: Record<number, RawCurve[]> = {
    0: curvesFor(20),
    1: curvesFor(60),
    2: curvesFor(0),
  };

  refreshRate = 120;
  /** Configurations sent to the compositor. */
  readonly displayConfigs: unknown[][] = [];
  readonly #objects: MockObject[] = [];
  readonly #names: number[] = [];

  static async start(): Promise<MockLaptop> {
    const connection = await Gio.DBusConnection.newForAddress(
      process.env.DBUS_SESSION_BUS_ADDRESS!,
      Gio.DBusConnectionFlags.AUTHENTICATION_CLIENT | Gio.DBusConnectionFlags.MESSAGE_BUS_CONNECTION,
      null,
    );
    const laptop = new MockLaptop(connection);
    await Promise.all(['org.freedesktop.UPower', 'org.gnome.Mutter.DisplayConfig', ASUSD_NAME].map(name => laptop.own(name)));
    return laptop;
  }

  private constructor(readonly connection: Gio.DBusConnection) {
    this.platform = this.#export('/xyz/ljones', {
      ...PLATFORM,
      values: {
        ChangePlatformProfileOnAc: true,
        ChangePlatformProfileOnBattery: true,
        ChargeControlEndThreshold: 80,
        DisableNvidiaPowerdOnBattery: true,
        EnablePptGroup: false,
        PlatformProfile: 0,
        PlatformProfileChoices: [2, 0, 1],
        PlatformProfileLinkedEpp: true,
        PlatformProfileOnAc: 1,
        PlatformProfileOnBattery: 2,
        ProfileBalancedEpp: 3,
        ProfilePerformanceEpp: 1,
        ProfileQuietEpp: 4,
        Version: '6.5.0',
      },
      methods: {
        NextPlatformProfile: {
          run: () => this.platform.change('PlatformProfile', ((this.platform.values.PlatformProfile as number) + 1) % 3),
        },
        OneShotFullCharge: {
          run: () => {
            this.platform.values.ChargeControlEndThreshold = 100;
          },
        },
      },
      write: (platform, property, value) => {
        const profile = platform.values.PlatformProfile as number;
        if (property === 'EnablePptGroup' && value && !this.curves[profile]!.some(curve => curve[3]))
          throw new Error('Custom fan curve is required to enable profile tuning');
        platform.change(property, value);
        // Choosing the mode of a power source enters it, whichever source is in use.
        if (property === 'PlatformProfileOnAc' || property === 'PlatformProfileOnBattery')
          platform.change('PlatformProfile', value);
      },
    });

    this.#export('/xyz/ljones', {
      ...FAN_CURVES,
      methods: {
        FanCurveData: {
          in: ['u'],
          out: ['a(s(yyyyyyyy)(yyyyyyyy)b)'],
          run: (profile: number) => this.curves[profile],
        },
        SetFanCurve: {
          in: ['u', '(s(yyyyyyyy)(yyyyyyyy)b)'],
          run: (profile: number, curve: RawCurve) => {
            this.curves[profile] = this.curves[profile]!.map(other => other[0] === curve[0]
              ? curve
              : other);
          },
        },
        SetFanCurvesEnabled: {
          in: ['u', 'b'],
          run: (profile: number, isEnabled: boolean) => {
            this.curves[profile] = this.curves[profile]!.map(([fan, speeds, temps]) => [fan, speeds, temps, isEnabled]);
          },
        },
        SetCurvesToDefaults: {
          in: ['u'],
          run: (profile: number) => {
            this.curves[profile] = curvesFor([20, 60, 0][profile]!);
          },
        },
      },
    });

    this.armoury = Object.fromEntries(Object.entries({
      boot_sound: toggle(0),
      dgpu_disable: toggle(0),
      gpu_mux_mode: toggle(1),
      panel_od: toggle(1),
      ppt_pl1_spl: range(45, 15, 80),
      ppt_pl2_sppt: range(60, 25, 80),
      ppt_pl3_fppt: range(80, 35, 80),
      nv_tgp: range(65, 55, 65),
      nv_dynamic_boost: range(25, 5, 25),
      nv_temp_target: range(87, 75, 87),
    }).map(([name, values]) => [
      name,
      this.#export(`/xyz/ljones/asus_armoury/${name}`, {
        ...ARMOURY,
        values,
        methods: {
          RestoreDefault: {
            run: () => {
              this.armoury[name]!.values.CurrentValue = values.DefaultValue;
            },
          },
        },
        write: (attribute, property, value) => {
          if (/^(?:ppt|nv)_/.test(name) && !this.platform.values.EnablePptGroup)
            throw new Error('Profile tuning is disabled');
          if (GPU_ATTRIBUTES.includes(name)) {
            attribute.values.QueuedGpuValue = value === attribute.values.CurrentValue
              ? -1
              : value;
          }
          else {
            attribute.change(property, value);
          }
        },
      }),
    ]));

    this.aura = this.#export('/xyz/ljones/aura/19b6_7_4', {
      ...AURA,
      values: {
        Brightness: 2,
        LedMode: 1,
        LedModeData: [
          1,
          0,
          [255, 60, 120],
          [40, 80, 255],
          'Med',
          'Right',
        ],
        LedPower: [
          [
            [1, true, true, false, true],
          ],
        ],
        SupportedBasicModes: [0, 1, 2, 3, 10],
        SupportedBrightness: [0, 1, 2, 3],
      },
      write: (aura, property, value) => {
        aura.change(property, value);
        if (property === 'LedMode') {
          aura.change('LedModeData', [
            value,
            0,
            [255, 60, 120],
            [40, 80, 255],
            'Med',
            'Right',
          ]);
        }
      },
    });

    this.slash = this.#export('/xyz/ljones/aura/193b_8_5', {
      ...SLASH,
      values: {
        Brightness: 128,
        Enabled: true,
        Interval: 2,
        Mode: 0x10,
        ShowBatteryWarning: true,
        ShowOnBattery: true,
        ShowOnBoot: true,
        ShowOnLidClosed: false,
        ShowOnShutdown: true,
        ShowOnSleep: true,
      },
    });

    const managed = [...this.#objects];
    this.#export('/', {
      name: 'org.freedesktop.DBus.ObjectManager',
      methods: {
        GetManagedObjects: {
          out: ['a{oa{sa{sv}}}'],
          run: () => {
            const objects: Record<string, Record<string, Record<string, Variant>>> = {};
            for (const object of managed)
              (objects[object.path] ??= {})[object.spec.name] = object.pack();
            return objects;
          },
        },
      },
    });

    this.battery = this.#export('/org/freedesktop/UPower/devices/battery_BAT1', {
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
      values: {
        Capacity: 81.7,
        ChargeCycles: 212,
        Energy: 44.8,
        EnergyFull: 59.7,
        EnergyFullDesign: 73,
        EnergyRate: 38.4,
        Percentage: 75,
        PowerSupply: true,
        State: 1,
        TimeToEmpty: 0n,
        TimeToFull: 1980n,
        Type: 2,
      },
    });
    this.upower = this.#export('/org/freedesktop/UPower', {
      name: 'org.freedesktop.UPower',
      properties: { OnBattery: 'b' },
      values: { OnBattery: false },
      methods: {
        EnumerateDevices: {
          out: ['ao'],
          run: () => [this.battery.path],
        },
      },
    });

    this.display = this.#export('/org/gnome/Mutter/DisplayConfig', {
      name: 'org.gnome.Mutter.DisplayConfig',
      signals: ['MonitorsChanged'],
      methods: {
        GetCurrentState: {
          out: [
            'u',
            'a((ssss)a(siiddada{sv})a{sv})',
            'a(iiduba(ssss)a{sv})',
            'a{sv}',
          ],
          run: () => [
            this.displayConfigs.length + 1,
            [
              [
                ['eDP-1', 'SDC', 'ATNA40CU05-0', '0x0'],
                [120, 60].flatMap(rate => [
                  mode(rate, rate === this.refreshRate),
                  mode(rate, false, true),
                ]),
                {
                  'is-builtin': new Variant('b', true),
                  'color-mode': new Variant('u', 0),
                },
              ],
            ],
            [
              [
                0,
                0,
                1.5,
                0,
                true,
                [
                  ['eDP-1', 'SDC', 'ATNA40CU05-0', '0x0'],
                ],
                {},
              ],
            ],
            {
              'layout-mode': new Variant('u', 1),
              'supports-changing-layout-mode': new Variant('b', true),
            },
          ],
        },
        ApplyMonitorsConfig: {
          in: [
            'u',
            'u',
            'a(iiduba(ssa{sv}))',
            'a{sv}',
          ],
          run: (...config: any[]) => {
            this.displayConfigs.push(config.slice(0, 4));
            this.refreshRate = Number(/@(\d+)/.exec(config[2][0][5][0][1])![1]);
            this.display.emit('MonitorsChanged');
          },
        },
      },
    });
  }

  setOnBattery(isOnBattery: boolean): void {
    this.battery.values.State = isOnBattery ? 2 : 1;
    this.upower.change('OnBattery', isOnBattery);
  }

  own(name: string): Promise<void> {
    return new Promise((resolve, reject) => {
      this.#names.push(Gio.busOwnNameOnConnection(
        this.connection,
        name,
        Gio.BusNameOwnerFlags.NONE,
        () => resolve(),
        () => reject(new Error(`Could not own ${name}`)),
      ));
    });
  }

  /** Leaves the bus, as when every service stops. */
  async stop(): Promise<void> {
    for (const name of this.#names.splice(0))
      Gio.busUnownName(name);
    for (const object of this.#objects.splice(0))
      object.dispose();
    await this.connection.close();
  }

  #export(path: string, spec: MockInterface): MockObject {
    const object = new MockObject(this.connection, path, spec);
    this.#objects.push(object);
    return object;
  }
}
