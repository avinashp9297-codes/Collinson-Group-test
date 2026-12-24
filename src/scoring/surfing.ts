import type { DailyMarine } from '../clients/openMeteo.js';
import { band, scale } from './scale.js';
import { thresholds } from './thresholds.js';

/** 0-100 for surfing. 0 when there is no sea data (inland) or no wave data for the day. */
export function scoreSurfing(marine: DailyMarine | null | undefined): number {
  if (!marine || marine.waveHeightMax == null || marine.wavePeriodMax == null) return 0;
  const t = thresholds.surfing;

  const windShare =
    marine.windWaveHeightMax != null && marine.waveHeightMax > 0
      ? marine.windWaveHeightMax / marine.waveHeightMax
      : 0.5; // unknown: assume middling

  return Math.round(
    band(marine.waveHeightMax, t.waveHeightM) * t.weights.waveHeight +
      scale(marine.wavePeriodMax, t.periodS.best, t.periodS.worst) * t.weights.period +
      scale(windShare, t.windWaveShare.best, t.windWaveShare.worst) * t.weights.cleanliness,
  );
}
