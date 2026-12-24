import type { DailyWeather } from '../clients/openMeteo.js';
import { scale } from './scale.js';
import { thresholds } from './thresholds.js';

/** 0-100 for skiing. Capped very low when there is no snow on the ground. */
export function scoreSkiing(day: DailyWeather): number {
  const t = thresholds.skiing;

  const score = Math.round(
    scale(day.snowDepthMax, t.snowDepthM.best, t.snowDepthM.worst) * t.weights.snowDepth +
      scale(day.snowfallSum, t.snowfallCm.best, t.snowfallCm.worst) * t.weights.snowfall +
      scale(day.tempMax, t.tempMaxC.best, t.tempMaxC.worst) * t.weights.temp +
      scale(day.windSpeedMax, t.windKmh.best, t.windKmh.worst) * t.weights.wind,
  );

  return day.snowDepthMax < t.minSnowDepthM ? Math.min(score, t.noSnowCap) : score;
}
