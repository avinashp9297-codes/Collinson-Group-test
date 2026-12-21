export const typeDefs = /* GraphQL */ `
  type Query {
    searchCities(city: String!, count: Int = 10): [City!]!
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
`;
