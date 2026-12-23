import type { CurvePoint, RawCurve } from '../src/asusd/fan-curves.js';
import { describe, expect, it } from 'vitest';
import { decodeCurve, encodeCurve, MAX_TEMPERATURE, MIN_TEMPERATURE, movePoint } from '../src/asusd/fan-curves.js';

const raw: RawCurve = [
  'CPU',
  [12, 43, 48, 58, 68, 94, 114, 255],
  [47, 62, 65, 68, 70, 72, 74, 76],
  true,
];

const points: CurvePoint[] = [
  { temperature: 40, speed: 10 },
  { temperature: 60, speed: 30 },
  { temperature: 80, speed: 50 },
];

describe('fan curves', () => {
  it('keep their fan, temperatures and state when read and written back', () => {
    const encoded = encodeCurve(decodeCurve(raw));
    expect(encoded[0]).toBe('CPU');
    expect(encoded[2]).toEqual(raw[2]);
    expect(encoded[3]).toBe(true);
  });

  it('lose less than one percent of speed to rounding', () => {
    const speeds = encodeCurve(decodeCurve(raw))[1];
    speeds.forEach((speed, index) => expect(Math.abs(speed - raw[1][index]!)).toBeLessThanOrEqual(2));
    expect(speeds[7]).toBe(255);
  });
});

describe('moving a point', () => {
  it('stays between the temperatures of its neighbors', () => {
    expect(movePoint(points, 1, { temperature: 95, speed: 30 })[1]!.temperature).toBe(80);
    expect(movePoint(points, 1, { temperature: 5, speed: 30 })[1]!.temperature).toBe(40);
  });

  it('stays inside the chart', () => {
    expect(movePoint(points, 0, { temperature: -10, speed: -10 })[0]).toEqual({ temperature: MIN_TEMPERATURE, speed: 0 });
    expect(movePoint(points, 2, { temperature: 200, speed: 200 })[2]).toEqual({ temperature: MAX_TEMPERATURE, speed: 100 });
  });

  it('pushes the speeds that would fall as the temperature rises', () => {
    expect(movePoint(points, 1, { temperature: 60, speed: 70 }).map(point => point.speed)).toEqual([10, 70, 70]);
    expect(movePoint(points, 1, { temperature: 60, speed: 5 }).map(point => point.speed)).toEqual([5, 5, 50]);
  });
});
