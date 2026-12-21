import { GraphQLError } from 'graphql';
import { searchCities } from '../clients/openMeteo.js';
import { OpenMeteoError } from '../utils/errors.js';

export const resolvers = {
  Query: {
    searchCities: async (_: unknown, args: { city: string; count: number }) => {
      const city = args.city.trim();
      if (!city) throw new GraphQLError('city must not be empty');
      if (args.count < 1 || args.count > 100) throw new GraphQLError('count must be between 1 and 100');

      try {
        return await searchCities(city, args.count);
      } catch (err) {
        if (err instanceof OpenMeteoError) {
          throw new GraphQLError('Weather provider is unavailable', { extensions: { code: 'UPSTREAM_ERROR' } });
        }
        throw err;
      }
    },
  },
};
