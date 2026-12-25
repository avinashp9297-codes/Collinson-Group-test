# Activity forecast

A GraphQL service that takes a city or town and scores how good each of the next 7 days is for **skiing**, **surfing**, **outdoor sightseeing** and **indoor sightseeing**. Weather comes from [Open-Meteo](https://open-meteo.com) (free, no API key) and is stored in SQLite, so it is not fetched on every request.

Decisions, assumptions and what I cut are in [NOTES.md](NOTES.md).

## Run it

Needs Node 22.13 or newer (`.nvmrc` says 24). Tested on 22 and 24. Node 22 prints an `ExperimentalWarning` about SQLite at startup, which is harmless.

```bash
nvm use          # optional
npm install
npm run dev      # http://localhost:4000/graphql
```

Open that URL in a browser for the GraphiQL playground, or `POST` to it from Postman or curl.

Other scripts: `npm run build`, `npm start` (runs the build), `npm run typecheck`.

## Query

```graphql
query {
  activityRankings(city: "Newquay", country: "GB") {
    location { name country timezone }
    dataFetchedAt
    stale
    activities {
      activity
      days { date score rank }
    }
  }
}
```

- `country` is optional (ISO code like `GB` or a name). Use it for ambiguous names such as Paris.
- `score` is 0-100, higher is better. `rank` is the day's position within the week for that activity (1 = best, ties share a rank).
- `dataFetchedAt` is when the weather was last fetched from Open-Meteo. `stale` is true if a refresh failed and older stored data was used.

To find the right city first:

```graphql
{ searchCities(city: "Paris", count: 5) { name admin1 countryCode latitude longitude } }
```

## How it works

```
request -> resolver -> weatherService -> SQLite (fresh?) -> yes: use it
                                                          -> no: Open-Meteo, store, use it
                                                          -> Open-Meteo down: stored data, stale: true
                    -> scoring (pure functions) -> scores and ranks
```

- **Storage:** a SQLite file at `data/weather.db`, created automatically and git-ignored. Locations, daily weather, daily waves and a fetch log.
- **Refresh:** a stored forecast is used if it is under 3 hours old and still covers 7 days from today in the city's timezone. Otherwise it is refetched and replaced in one transaction. Concurrent requests for a city share one refresh.
- **Open-Meteo calls:** geocoding (once per city), forecast, and marine (waves, for surfing). Inland places return no wave data, so surfing scores 0.
- **Scoring:** rule-based. Each factor (rain, temperature, snow depth, wave height and so on) is mapped to 0-1 and weighted. All weights and thresholds are in `src/scoring/thresholds.ts`.

## Configuration

Environment variables, all optional:

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `4000` | HTTP port |
| `DB_PATH` | `data/weather.db` | SQLite file (`:memory:` for none) |
| `CACHE_TTL_MINUTES` | `180` | Age after which stored weather is refetched |
| `GEOCODING_URL`, `FORECAST_URL`, `MARINE_URL` | Open-Meteo URLs | Override the upstream endpoints |

## Layout

```
src/
  server.ts            starts the server
  config.ts            settings and URLs
  graphql/             typeDefs.ts, resolvers.ts
  clients/openMeteo.ts the only code that talks to Open-Meteo
  services/            cache and refresh logic
  db/                  SQLite schema and queries
  scoring/             one file per activity, plus thresholds.ts
  utils/errors.ts
```

## Key assumptions

- "Next 7 days" is today plus 6, in the city's own timezone.
- The first geocoding match is used unless `country` is given.
- Forecasts are for the town's coordinates, not a ski slope or a specific beach, so a valley town understates ski conditions.
- Thresholds are my judgment, not validated by a skier or surfer.
- Metric units.

See [NOTES.md](NOTES.md) for the full list, the open questions and the known limitations (including that `node:sqlite` is experimental and that there are no automated tests).
