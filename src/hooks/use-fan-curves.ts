import type { FanCurves } from '../asusd/client.js';
import type { FanCurve } from '../asusd/fan-curves.js';
import { useCallback, useEffect, useState } from 'react';
import { loadCurves, resetCurves, saveCurve, setCurvesEnabled } from '../asusd/fan-curves.js';
import { useAttempt } from './use-attempt.js';

interface LoadedCurves {
  readonly profile: number;
  readonly curves: readonly FanCurve[];
}

/** The fan curves of a mode, which asusd never reports changes of. */
export function useFanCurves(fanCurves: FanCurves, profile: number) {
  const attempt = useAttempt();
  const [loaded, setLoaded] = useState<LoadedCurves | null>(null);

  const show = useCallback((curves: readonly FanCurve[]) => {
    // A write that ends after a switch to another mode must not bring back the curves of the previous one.
    setLoaded(current => current && current.profile !== profile
      ? current
      : { profile, curves });
  }, [profile]);

  useEffect(() => {
    let isCancelled = false;
    void attempt(async () => {
      const curves = await loadCurves(fanCurves, profile);
      if (!isCancelled)
        setLoaded({ profile, curves });
    });
    return () => {
      isCancelled = true;
    };
  }, [attempt, fanCurves, profile]);

  /** Shows the curves as they will be, then writes them and reads back what asusd made of them. */
  const change = async (expected: readonly FanCurve[], write: () => Promise<void>) => {
    show(expected);
    const isWritten = await attempt(write);
    await attempt(async () => show(await loadCurves(fanCurves, profile)));
    return isWritten;
  };

  const curves = loaded?.profile === profile
    ? loaded.curves
    : [];

  return {
    curves,
    save: (curve: FanCurve) => change(
      curves.map(other => other.fan === curve.fan
        ? curve
        : other),
      () => saveCurve(fanCurves, profile, curve),
    ),
    setEnabled: (isEnabled: boolean) => change(
      curves.map(curve => ({ ...curve, isEnabled })),
      () => setCurvesEnabled(fanCurves, profile, isEnabled),
    ),
    reset: () => change(curves, () => resetCurves(fanCurves, profile)),
  };
}
