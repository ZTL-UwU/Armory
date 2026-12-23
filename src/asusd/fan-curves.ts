import type { FanCurves } from './client.js';
import { Variant } from '@gtkx/gi/glib';

export type EightBytes = [number, number, number, number, number, number, number, number];

/** A fan's name, its speed at each point from 0 to 255, the temperature of each point in °C, and whether it is used. */
export type RawCurve = [string, EightBytes, EightBytes, boolean];

export interface CurvePoint {
  /** Degrees Celsius. */
  readonly temperature: number;
  /** Percent of the fan's full speed. */
  readonly speed: number;
}

export interface FanCurve {
  readonly fan: string;
  readonly points: readonly CurvePoint[];
  readonly isEnabled: boolean;
}

export const MIN_TEMPERATURE = 20;
export const MAX_TEMPERATURE = 100;

const FAN_LABELS: Record<string, string> = {
  CPU: 'CPU',
  GPU: 'GPU',
  MID: 'Middle',
};

export const describeFan = (fan: string): string => FAN_LABELS[fan] ?? fan;

export function decodeCurve([fan, speeds, temperatures, isEnabled]: RawCurve): FanCurve {
  return {
    fan,
    isEnabled,
    points: speeds.map((speed, index) => ({
      temperature: temperatures[index]!,
      speed: Math.round(speed / 255 * 100),
    })),
  };
}

export function encodeCurve({ fan, points, isEnabled }: FanCurve): RawCurve {
  return [
    fan,
    points.map(point => Math.round(point.speed / 100 * 255)) as EightBytes,
    points.map(point => Math.round(point.temperature)) as EightBytes,
    isEnabled,
  ];
}

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

/**
 * Moves one point of a curve, keeping it between its neighbours in temperature and pushing the speed of the others
 * along, since neither may ever fall as the curve goes on.
 */
export function movePoint(points: readonly CurvePoint[], index: number, target: CurvePoint): CurvePoint[] {
  const temperature = clamp(
    Math.round(target.temperature),
    points[index - 1]?.temperature ?? MIN_TEMPERATURE,
    points[index + 1]?.temperature ?? MAX_TEMPERATURE,
  );
  const speed = clamp(Math.round(target.speed), 0, 100);

  return points.map((point, other) => {
    if (other === index)
      return { temperature, speed };
    const pushed = other < index
      ? Math.min(point.speed, speed)
      : Math.max(point.speed, speed);
    return { ...point, speed: pushed };
  });
}

export async function loadCurves(fanCurves: FanCurves, profile: number): Promise<FanCurve[]> {
  const [curves] = await fanCurves.call<'(a(s(yyyyyyyy)(yyyyyyyy)b))'>('FanCurveData', new Variant('(u)', [profile]));
  return curves.map(decodeCurve);
}

export async function saveCurve(fanCurves: FanCurves, profile: number, curve: FanCurve): Promise<void> {
  await fanCurves.call('SetFanCurve', new Variant('(u(s(yyyyyyyy)(yyyyyyyy)b))', [
    profile,
    encodeCurve(curve),
  ]));
}

export async function setCurvesEnabled(fanCurves: FanCurves, profile: number, isEnabled: boolean): Promise<void> {
  await fanCurves.call('SetFanCurvesEnabled', new Variant('(ub)', [profile, isEnabled]));
}

export async function resetCurves(fanCurves: FanCurves, profile: number): Promise<void> {
  await fanCurves.call('SetCurvesToDefaults', new Variant('(u)', [profile]));
}
