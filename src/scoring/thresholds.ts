/**
 * Every tunable number used by scoring. These are judgment calls, not science:
 * change them here and nothing else needs to move.
 *
 * Range format [zeroLow, idealLow, idealHigh, zeroHigh]:
 *   value <= zeroLow or >= zeroHigh -> 0, between idealLow and idealHigh -> 1, linear in between.
 * Weights in each activity sum to 100.
 */
export const thresholds = {
  outdoor: {
    weights: { rain: 35, temp: 30, sunshine: 15, wind: 10, weatherCode: 10 },
    rainMm: { best: 0, worst: 5 },
    tempC: [0, 15, 25, 35],
    windKmh: { best: 20, worst: 50 },
  },
  indoor: {
    // indoor = base + (100 - outdoor) * slope, so it is 50..100 and never 0
    base: 50,
    slope: 0.5,
  },
  skiing: {
    weights: { snowDepth: 40, snowfall: 15, temp: 25, wind: 20 },
    snowDepthM: { worst: 0, best: 0.5 },
    snowfallCm: { worst: 0, best: 10 },
    tempMaxC: { best: 0, worst: 6 },
    windKmh: { best: 20, worst: 60 },
    // below this depth there is nothing to ski on, whatever else is true
    minSnowDepthM: 0.05,
    noSnowCap: 10,
  },
  surfing: {
    weights: { waveHeight: 50, period: 30, cleanliness: 20 },
    waveHeightM: [0.3, 1, 2.5, 4.5],
    periodS: { worst: 6, best: 10 },
    // wind-wave share of total wave height: low = clean swell, high = messy chop
    windWaveShare: { best: 0.4, worst: 1 },
  },
} as const;
