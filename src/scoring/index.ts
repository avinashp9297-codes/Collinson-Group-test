import type { DailyMarine, DailyWeather } from '../clients/openMeteo.js';
import { scoreIndoor } from './indoor.js';
import { scoreOutdoor } from './outdoor.js';
import { scoreSkiing } from './skiing.js';
import { scoreSurfing } from './surfing.js';

export const ACTIVITIES = ['SKIING', 'SURFING', 'OUTDOOR_SIGHTSEEING', 'INDOOR_SIGHTSEEING'] as const;
export type Activity = (typeof ACTIVITIES)[number];

export interface DayScore {
  date: string;
  score: number; // 0-100
  rank: number; // 1 = best day of the week for this activity; ties share a rank
}

export function scoreDay(activity: Activity, weather: DailyWeather, marine: DailyMarine | null | undefined): number {
  switch (activity) {
    case 'SKIING':
      return scoreSkiing(weather);
    case 'SURFING':
      return scoreSurfing(marine);
    case 'OUTDOOR_SIGHTSEEING':
      return scoreOutdoor(weather);
    case 'INDOOR_SIGHTSEEING':
      return scoreIndoor(weather);
  }
}

/**
 * Scores every day for one activity and ranks the days (1 = best).
 * `marine` is matched to weather days by date, so a missing marine day only affects surfing.
 */
export function scoreActivity(
  activity: Activity,
  weather: DailyWeather[],
  marine: DailyMarine[] | null,
): DayScore[] {
  const marineByDate = new Map(marine?.map((m) => [m.date, m]));
  const scored = weather.map((day) => ({ date: day.date, score: scoreDay(activity, day, marineByDate.get(day.date)) }));
  return scored.map((d) => ({ ...d, rank: 1 + scored.filter((o) => o.score > d.score).length }));
}
