import { Variant } from '@gtkx/gi/glib';
import { describe, expect, it } from 'vitest';
import { ApplyMethod, automaticRate, configWithPanelRate, panelModesOf } from '../src/system/display.js';

type State = Parameters<typeof panelModesOf>[0];

const current = {
  'is-current': new Variant('b', true),
};
const variable = {
  'refresh-rate-mode': new Variant('s', 'variable'),
};

function mode(id: string, width: number, rate: number, properties: Record<string, Variant> = {}): State[1][number][1][number] {
  return [
    id,
    width,
    1440,
    rate,
    1,
    [1, 2],
    properties,
  ];
}

function stateWith(panelModes: State[1][number][1]): State {
  return [
    7,
    [
      [
        ['DP-1', 'SKG', 'H24T7', '1'],
        [
          mode('dp-180', 2560, 180.0002, current),
          mode('dp-60', 2560, 60),
        ],
        {},
      ],
      [
        ['eDP-1', 'SDC', 'ATNA', '0'],
        panelModes,
        {
          'is-builtin': new Variant('b', true),
          'color-mode': new Variant('u', 1),
          'min-refresh-rate': new Variant('i', 48),
        },
      ],
    ],
    [
      [
        0,
        0,
        1.5,
        0,
        false,
        [
          ['eDP-1', 'SDC', 'ATNA', '0'],
        ],
        {},
      ],
      [
        1920,
        0,
        1,
        0,
        true,
        [
          ['DP-1', 'SKG', 'H24T7', '1'],
        ],
        {},
      ],
    ],
    {
      'layout-mode': new Variant('u', 1),
      'supports-changing-layout-mode': new Variant('b', true),
    },
  ];
}

const state = stateWith([
  mode('e-120', 2880, 120.0003, current),
  mode('e-120-vrr', 2880, 120.0003, variable),
  mode('e-60', 2880, 60.0007),
  mode('e-60-vrr', 2880, 60.0007, variable),
  mode('e-small-90', 1920, 90),
]);

describe('the built-in panel', () => {
  it('offers the rates of its current resolution once each', () => {
    expect(panelModesOf(state)).toMatchObject({
      connector: 'eDP-1',
      rates: [60, 120],
      currentRate: 120,
      isVariable: false,
    });
  });

  it('is missing while it is off', () => {
    expect(panelModesOf(stateWith([
      mode('e-120', 2880, 120),
    ]))).toBeNull();
  });
});

describe('a new refresh rate', () => {
  it('leaves everything else as it is', () => {
    const [serial, method, logical, properties] = configWithPanelRate(state, 60, ApplyMethod.Temporary)!;
    expect([serial, method]).toEqual([7, 1]);
    expect(logical.map(monitor => monitor.slice(0, 5))).toEqual([
      [0, 0, 1.5, 0, false],
      [1920, 0, 1, 0, true],
    ]);
    expect(logical.map(monitor => monitor[5].map(([connector, id]) => [connector, id]))).toEqual([
      [
        ['eDP-1', 'e-60'],
      ],
      [
        ['DP-1', 'dp-180'],
      ],
    ]);
    expect(Object.keys(logical[0]![5][0]![2])).toEqual(['color-mode']);
    expect(Object.keys(properties)).toEqual(['layout-mode']);
  });

  it('keeps a variable refresh rate variable', () => {
    const withVrr = stateWith([
      mode('e-120', 2880, 120),
      mode('e-120-vrr', 2880, 120, {
        ...variable,
        ...current,
      }),
      mode('e-60', 2880, 60),
      mode('e-60-vrr', 2880, 60, variable),
    ]);
    expect(configWithPanelRate(withVrr, 60, ApplyMethod.Temporary)![2][0]![5][0]![1]).toBe('e-60-vrr');
  });

  it('must be one the panel has', () => {
    expect(configWithPanelRate(state, 90, ApplyMethod.Temporary)).toBeNull();
  });
});

describe('the automatic refresh rate', () => {
  it('is the fastest on AC power and the slowest smooth one on battery', () => {
    expect(automaticRate([48, 60, 120], false)).toBe(120);
    expect(automaticRate([48, 60, 120], true)).toBe(60);
    expect(automaticRate([40, 48], true)).toBe(48);
    expect(automaticRate([], true)).toBeNull();
  });
});
