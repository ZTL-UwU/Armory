import { join } from 'node:path';
import { listDirectory, readNumber, readText } from './files.js';

export interface FanReading {
  readonly fan: string;
  readonly rpm: number;
}

export interface Readings {
  /** Degrees Celsius. */
  readonly cpuTemperature: number | null;
  /** Percent of all cores, since the previous reading. */
  readonly cpuUsage: number | null;
  readonly integratedGpuTemperature: number | null;
  /** Watts drawn by the processor package. */
  readonly packagePower: number | null;
  readonly fans: readonly FanReading[];
  /** Whether the dedicated GPU is powered, or null without one. */
  readonly isDedicatedGpuActive: boolean | null;
}

interface CpuTimes {
  readonly idle: number;
  readonly total: number;
}

interface Sources {
  readonly cpuTemperature: string | null;
  readonly integratedGpuTemperature: string | null;
  readonly packagePower: string | null;
  readonly fans: readonly { readonly fan: string; readonly path: string }[];
  readonly dedicatedGpuStatus: string | null;
}

const CPU_DRIVERS = ['k10temp', 'zenpower', 'coretemp'];
const NVIDIA_VENDOR = '0x10de';
const DISPLAY_CLASS = /^0x03/;

export function parseCpuTimes(stat: string): CpuTimes | null {
  const [name, ...fields] = stat.split('\n', 1)[0]!.trim().split(/\s+/);
  // Time spent in guests, the last two fields, is already part of the user time.
  const times = fields.slice(0, 8).map(Number);
  if (name !== 'cpu' || times.length < 5 || times.some(Number.isNaN))
    return null;
  return {
    idle: times[3]! + times[4]!,
    total: times.reduce((sum, time) => sum + time, 0),
  };
}

export function cpuUsageBetween(before: CpuTimes, after: CpuTimes): number | null {
  const total = after.total - before.total;
  if (total <= 0)
    return null;
  return Math.min(Math.max(100 * (1 - (after.idle - before.idle) / total), 0), 100);
}

/** `cpu_fan` becomes `CPU` and `mid_fan` becomes `MID`, the names asusd gives the same fans. */
const fanName = (label: string) => label.replace(/[_ ]fan$/i, '').toUpperCase();

/**
 * Reads temperatures, fans and power from the kernel.
 *
 * The sensors of a dedicated GPU are left alone: asking for them wakes it up and drains the battery.
 */
export class Sensors {
  readonly #root: string;
  #sources: Promise<Sources> | null = null;
  #cpuTimes: CpuTimes | null = null;

  constructor(root = '/') {
    this.#root = root;
  }

  async read(): Promise<Readings> {
    this.#sources ??= this.#findSources();
    const sources = await this.#sources;
    const readScaled = async (path: string | null, scale: number) => {
      const value = path === null
        ? null
        : await readNumber(path);
      return value === null
        ? null
        : value / scale;
    };

    const [cpuTemperature, integratedGpuTemperature, packagePower, cpuUsage, status, fans] = await Promise.all([
      readScaled(sources.cpuTemperature, 1000),
      readScaled(sources.integratedGpuTemperature, 1000),
      readScaled(sources.packagePower, 1_000_000),
      this.#readCpuUsage(),
      sources.dedicatedGpuStatus === null
        ? null
        : readText(sources.dedicatedGpuStatus),
      Promise.all(sources.fans.map(async ({ fan, path }) => ({ fan, rpm: await readNumber(path) }))),
    ]);

    return {
      cpuTemperature,
      cpuUsage,
      integratedGpuTemperature,
      packagePower,
      fans: fans.filter((reading): reading is FanReading => reading.rpm !== null),
      isDedicatedGpuActive: status === null
        ? null
        : status === 'active',
    };
  }

  async #readCpuUsage(): Promise<number | null> {
    const stat = await readText(join(this.#root, 'proc/stat'));
    const times = stat === null
      ? null
      : parseCpuTimes(stat);
    const previous = this.#cpuTimes;
    this.#cpuTimes = times;
    return times && previous
      ? cpuUsageBetween(previous, times)
      : null;
  }

  async #findSources(): Promise<Sources> {
    const hwmon = join(this.#root, 'sys/class/hwmon');
    const devices = await Promise.all((await listDirectory(hwmon)).map(async (entry) => {
      const path = join(hwmon, entry);
      return { path, name: await readText(join(path, 'name')), files: await listDirectory(path) };
    }));

    const cpu = devices.find(({ name }) => name !== null && CPU_DRIVERS.includes(name));
    let integratedGpu: typeof devices[number] | undefined;
    for (const device of devices) {
      // Only the integrated GPU reports the voltage of the processor's other parts.
      if (device.name === 'amdgpu' && await readText(join(device.path, 'in1_label')) === 'vddnb')
        integratedGpu = device;
    }

    const fanDevice = devices.find(({ name }) => name === 'asus');
    const fans = await Promise.all((fanDevice?.files ?? [])
      .filter(file => /^fan\d+_input$/.test(file))
      .map(async (file) => {
        const label = await readText(join(fanDevice!.path, file.replace('_input', '_label')));
        return {
          fan: fanName(label ?? file.replace('_input', '')),
          path: join(fanDevice!.path, file),
        };
      }));

    const inDevice = (device: typeof devices[number] | undefined, ...files: string[]) => {
      const file = files.find(candidate => device?.files.includes(candidate));
      return device && file
        ? join(device.path, file)
        : null;
    };

    return {
      cpuTemperature: inDevice(cpu, 'temp1_input'),
      integratedGpuTemperature: inDevice(integratedGpu, 'temp1_input'),
      packagePower: inDevice(integratedGpu, 'power1_input', 'power1_average'),
      fans,
      dedicatedGpuStatus: await this.#findDedicatedGpu(),
    };
  }

  async #findDedicatedGpu(): Promise<string | null> {
    const devices = join(this.#root, 'sys/bus/pci/devices');
    for (const entry of await listDirectory(devices)) {
      const path = join(devices, entry);
      const [vendor, type] = await Promise.all([
        readText(join(path, 'vendor')),
        readText(join(path, 'class')),
      ]);
      if (vendor === NVIDIA_VENDOR && type !== null && DISPLAY_CLASS.test(type))
        return join(path, 'power/runtime_status');
    }
    return null;
  }
}
