import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cpuUsageBetween, parseCpuTimes, Sensors } from '../src/system/sensors.js';

let root: string;

async function writeFiles(files: Record<string, string>) {
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), `${content}\n`);
  }
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'armory-sensors-'));
});

afterEach(() => rm(root, { recursive: true, force: true }));

describe('sensors', () => {
  it('reads the devices of a laptop with two GPUs', async () => {
    await writeFiles({
      'sys/class/hwmon/hwmon0/name': 'k10temp',
      'sys/class/hwmon/hwmon0/temp1_input': '61250',
      'sys/class/hwmon/hwmon1/name': 'amdgpu',
      'sys/class/hwmon/hwmon1/in1_label': 'vddnb',
      'sys/class/hwmon/hwmon1/temp1_input': '48000',
      'sys/class/hwmon/hwmon1/power1_input': '18500000',
      'sys/class/hwmon/hwmon2/name': 'asus',
      'sys/class/hwmon/hwmon2/fan1_input': '2400',
      'sys/class/hwmon/hwmon2/fan1_label': 'cpu_fan',
      'sys/class/hwmon/hwmon2/fan3_input': '0',
      'sys/class/hwmon/hwmon2/fan3_label': 'mid_fan',
      'sys/bus/pci/devices/0000:01:00.0/vendor': '0x10de',
      'sys/bus/pci/devices/0000:01:00.0/class': '0x030000',
      'sys/bus/pci/devices/0000:01:00.0/power/runtime_status': 'suspended',
      'sys/bus/pci/devices/0000:01:00.1/vendor': '0x10de',
      'sys/bus/pci/devices/0000:01:00.1/class': '0x040300',
    });

    expect(await new Sensors(root).read()).toEqual({
      cpuTemperature: 61.25,
      cpuUsage: null,
      integratedGpuTemperature: 48,
      packagePower: 18.5,
      fans: [
        { fan: 'CPU', rpm: 2400 },
        { fan: 'MID', rpm: 0 },
      ],
      isDedicatedGpuActive: false,
    });
  });

  it('leaves out what the laptop does not have', async () => {
    expect(await new Sensors(root).read()).toEqual({
      cpuTemperature: null,
      cpuUsage: null,
      integratedGpuTemperature: null,
      packagePower: null,
      fans: [],
      isDedicatedGpuActive: null,
    });
  });

  it('measures CPU usage between two readings', () => {
    const before = parseCpuTimes('cpu  100 0 100 800 0 0 0 0 0 0\ncpu0 1 1 1 1')!;
    const after = parseCpuTimes('cpu  150 0 125 825 0 0 0 0 0 0')!;
    expect(cpuUsageBetween(before, after)).toBe(75);
    expect(cpuUsageBetween(after, after)).toBeNull();
    expect(parseCpuTimes('nonsense')).toBeNull();
  });
});
