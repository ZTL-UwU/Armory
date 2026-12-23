import { describe, expect, it } from 'vitest';
import { availableGpuModes, gpuModeOf, writesForGpuMode } from '../src/asusd/gpu-mode.js';

const both = { disable: 0, mux: 1 };

describe('gpu modes', () => {
  it('follow from the two switches', () => {
    expect(gpuModeOf({ disable: 1, mux: 1 })).toBe('eco');
    expect(gpuModeOf({ disable: 0, mux: 1 })).toBe('standard');
    expect(gpuModeOf({ disable: 0, mux: 0 })).toBe('ultimate');
    expect(gpuModeOf({ disable: 1, mux: undefined })).toBe('eco');
  });

  it('are limited to the switches the laptop has', () => {
    const modes = (switches: Parameters<typeof availableGpuModes>[0]) => availableGpuModes(switches).map(({ mode }) => mode);
    expect(modes(both)).toEqual(['eco', 'standard', 'ultimate']);
    expect(modes({ disable: 0, mux: undefined })).toEqual(['eco', 'standard']);
    expect(modes({ disable: undefined, mux: 1 })).toEqual(['standard', 'ultimate']);
    expect(modes({ disable: undefined, mux: undefined })).toEqual(['standard']);
  });

  it('turn the dedicated GPU on before moving the display to it', () => {
    expect(writesForGpuMode('ultimate', { disable: 1, mux: 1 })).toEqual([
      ['dgpu_disable', 0],
      ['gpu_mux_mode', 0],
    ]);
  });

  it('never turn off the GPU the display is wired to', () => {
    expect(writesForGpuMode('eco', { disable: 0, mux: 0 })).toEqual([
      ['dgpu_disable', 1],
      ['gpu_mux_mode', 1],
    ]);
    expect(writesForGpuMode('eco', { disable: 0, mux: undefined })).toEqual([
      ['dgpu_disable', 1],
    ]);
  });
});
