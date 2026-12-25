export const typeDefs = /* GraphQL */ `
  type Query {
    "Looks up a city by name using the Open-Meteo geocoding API."
    searchCities(city: String!, count: Int = 10): [City!]!

    """
    Ranks the next 7 days for each activity in a city.
    country (optional) is an ISO code like "FR" or a name like "France", to pick between same-named cities.
    """
    activityRankings(city: String!, country: String): Ranking!
  }

  type City {
    name: String!
    country: String!
    countryCode: String!
    admin1: String
    latitude: Float!
    longitude: Float!
    timezone: String!
  }

  enum Activity {
    SKIING
    SURFING
    OUTDOOR_SIGHTSEEING
    INDOOR_SIGHTSEEING
  }

  type Ranking {
    location: City!
    "When the underlying weather was last fetched from Open-Meteo (ISO 8601, UTC)."
    dataFetchedAt: String!
    "True if a refresh failed and older stored data was used instead."
    stale: Boolean!
    activities: [ActivityRanking!]!
  }

  type ActivityRanking {
    activity: Activity!
    "The 7 days in date order."
    days: [DayScore!]!
  }

  type DayScore {
    date: String!
    "0-100, higher is better."
    score: Int!
    "1 = best day of the week for this activity. Tied days share a rank."
    rank: Int!
  }
`;
