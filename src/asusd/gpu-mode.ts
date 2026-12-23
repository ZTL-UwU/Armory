import type { ArmouryAttribute } from './client.js';

/**
 * How the laptop uses its two GPUs, by the names G-Helper gives the modes:
 * `eco` turns the dedicated GPU off, `standard` renders on it on demand, and `ultimate` wires the display to it.
 */
export type GpuMode = 'eco' | 'standard' | 'ultimate';

export const DISABLE_ATTRIBUTE = 'dgpu_disable';
export const MUX_ATTRIBUTE = 'gpu_mux_mode';

export type GpuAttribute = typeof DISABLE_ATTRIBUTE | typeof MUX_ATTRIBUTE;

export interface GpuModeInfo {
  readonly mode: GpuMode;
  readonly label: string;
  readonly description: string;
}

export const GPU_MODES: readonly GpuModeInfo[] = [
  { mode: 'eco', label: 'Eco', description: 'Integrated graphics only. The dedicated GPU is off.' },
  { mode: 'standard', label: 'Standard', description: 'Integrated graphics, with the dedicated GPU on demand.' },
  { mode: 'ultimate', label: 'Ultimate', description: 'The dedicated GPU drives the built-in display.' },
];

export interface GpuSwitches {
  /** `dgpu_disable`, 1 when the dedicated GPU is off, or undefined when the laptop has no such switch. */
  readonly disable: number | undefined;
  /** `gpu_mux_mode`, 0 when the display is wired to the dedicated GPU. */
  readonly mux: number | undefined;
}

export function gpuModeOf({ disable, mux }: GpuSwitches): GpuMode {
  if (mux === 0)
    return 'ultimate';
  return disable === 1
    ? 'eco'
    : 'standard';
}

export function availableGpuModes({ disable, mux }: GpuSwitches): GpuModeInfo[] {
  return GPU_MODES.filter(({ mode }) =>
    mode === 'standard' || (mode === 'eco'
      ? disable !== undefined
      : mux !== undefined));
}

/** The writes that select a mode, in order. The dedicated GPU must be on before the display can move to it. */
export function writesForGpuMode(mode: GpuMode, { disable, mux }: GpuSwitches): [GpuAttribute, number][] {
  const writes: [GpuAttribute, number][] = [];
  if (disable !== undefined) {
    writes.push([
      DISABLE_ATTRIBUTE,
      mode === 'eco'
        ? 1
        : 0,
    ]);
  }
  if (mux !== undefined) {
    writes.push([
      MUX_ATTRIBUTE,
      mode === 'ultimate'
        ? 0
        : 1,
    ]);
  }
  return writes;
}

/**
 * Queues a mode for the next restart, which is when asusd applies it. Until then the attributes keep their value and
 * report the new one in `QueuedGpuValue`.
 */
export async function queueGpuMode(
  mode: GpuMode,
  switches: GpuSwitches,
  armoury: ReadonlyMap<string, ArmouryAttribute>,
): Promise<void> {
  for (const [name, value] of writesForGpuMode(mode, switches))
    await armoury.get(name)?.set('CurrentValue', value, { isDeferred: true });
}
