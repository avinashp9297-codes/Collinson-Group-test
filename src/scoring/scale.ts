const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Linear map: `best` -> 1, `worst` -> 0, clamped. Works whether best < worst or best > worst. */
export function scale(value: number, best: number, worst: number): number {
  return clamp01((value - worst) / (best - worst));
}

/** Trapezoid: 0 outside [zeroLow, zeroHigh], 1 inside [idealLow, idealHigh], linear between. */
export function band(value: number, [zeroLow, idealLow, idealHigh, zeroHigh]: readonly number[]): number {
  if (value < idealLow) return scale(value, idealLow, zeroLow);
  if (value > idealHigh) return scale(value, idealHigh, zeroHigh);
  return 1;
}
