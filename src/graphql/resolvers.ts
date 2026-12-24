import { GraphQLError } from 'graphql';
import { fetchForecast, fetchMarine, geocode, searchCities } from '../clients/openMeteo.js';
import { ACTIVITIES, scoreActivity } from '../scoring/index.js';
import { OpenMeteoError } from '../utils/errors.js';

/** Runs `fn`, turning Open-Meteo failures into a safe client-facing error. */
async function withUpstreamErrors<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof OpenMeteoError) {
      throw new GraphQLError('Weather provider is unavailable', { extensions: { code: 'UPSTREAM_ERROR' } });
    }
    throw err;
  }
}

export const resolvers = {
  Query: {
    searchCities: async (_: unknown, args: { city: string; count: number }) => {
      const city = args.city.trim();
      if (!city) throw new GraphQLError('city must not be empty');
      if (args.count < 1 || args.count > 100) throw new GraphQLError('count must be between 1 and 100');

      return withUpstreamErrors(() => searchCities(city, args.count));
    },

    activityRankings: async (_: unknown, args: { city: string; country?: string | null }) => {
      const city = args.city.trim();
      if (!city) throw new GraphQLError('city must not be empty');

      return withUpstreamErrors(async () => {
        const location = await geocode(city, args.country ?? undefined);
        if (!location) {
          throw new GraphQLError(`No city found matching "${city}"`, { extensions: { code: 'CITY_NOT_FOUND' } });
        }

        const [weather, marine] = await Promise.all([
          fetchForecast(location.latitude, location.longitude),
          fetchMarine(location.latitude, location.longitude),
        ]);

        return {
          location,
          activities: ACTIVITIES.map((activity) => ({
            activity,
            days: scoreActivity(activity, weather, marine),
          })),
        };
      });
    },
  },
};
