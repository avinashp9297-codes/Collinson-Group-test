import type { DailyWeather } from '../clients/openMeteo.js';
import { scoreOutdoor } from './outdoor.js';
import { thresholds } from './thresholds.js';

/** 0-100 for museums and similar. Always decent, and better the worse the outdoor day is. */
export function scoreIndoor(day: DailyWeather): number {
  const { base, slope } = thresholds.indoor;
  return Math.round(base + (100 - scoreOutdoor(day)) * slope);
}
