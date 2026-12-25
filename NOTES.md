# Working notes

Decision log, in the order things happened. Written as I went, not polished.

## How I worked

Built in one pair-programming session with an AI assistant (Kiro). The order was deliberate:

1. Agreed an architecture and the three Open-Meteo endpoints before writing code.
2. Ran the real endpoints (Paris) in Postman and pasted the responses into the session, so the design was checked against real data rather than assumptions.
3. Built the client, then scoring, then the GraphQL query (live calls only), and only then storage. Scoring came before storage because it is the riskiest part: if rankings looked wrong I wanted to know before building around them.
4. Checked each step against live data (Paris inland, Newquay surf, Chamonix snow) rather than only compiling.
5. Finished by installing from a clean copy of the project (`npm ci`, build, start, one query) to confirm the README steps work as written.

The commits are checkpoints from that session: the client and server scaffold, then scoring and the ranking query, then storage.

## Questions I would normally ask a product manager, and what I assumed

| Question | Assumption |
|---|---|
| What does "ranks how good the next 7 days will be" mean: rank activities, or rank days? | For each activity, a 0-100 score per day plus the rank of each day within the week (1 = best). Callers can compare activities by comparing scores. No cross-activity ranking is returned. |
| Which "Paris" when a name is ambiguous? | First geocoding match (highest ranked by Open-Meteo). Optional `country` argument (ISO code or name) overrides. `searchCities` lists candidates. |
| What is "the next 7 days"? | Today plus 6 more, in the city's own timezone. |
| Are weights and thresholds fixed by the business? | No. They are my judgment, all in `src/scoring/thresholds.ts`. A domain expert (ski/surf guide) should set them. |
| Skiing in a town that is not a resort? | The forecast is for the town's coordinates, not the slopes, so a valley town like Chamonix understates snow and overstates temperature. Not modelled: resort altitude or proximity. |
| Surfing for an inland city? | Score 0 for every day. |
| Does a day with no snow on the ground allow skiing? | No. Score is capped at 10 below 5 cm of snow depth. |
| How old can data be? | 3 hours (`CACHE_TTL_MINUTES`). Open-Meteo models refresh every few hours, so shorter gains nothing. |
| What if Open-Meteo is down? | Serve stored data and flag `stale: true`. If nothing is stored, return an error. |
| Units? | Metric. |

## Decisions and why

- **TypeScript, graphql-yoga, Node 24.** Yoga is a thin layer over `graphql` with a built-in playground. `engines` says `>=22.13` because that is where `node:sqlite` works without a flag.
- **SQLite via `node:sqlite`.** One file, no server, no native build, so a reviewer can run it with `npm start`. Trade-off below.
- **Read-through cache, not a background scheduler.** Data is refreshed only for cities someone asks about. Simpler, and no wasted calls for cities nobody wants.
- **One refresh per city at a time.** Concurrent requests for the same city share one upstream call (an in-memory promise map).
- **Replace, don't merge, on refresh.** All of a location's rows are deleted and re-inserted in one transaction. A reader never sees a half-written forecast, and days that fell out of the window do not linger.
- **Freshness requires 7 days from today.** After midnight in the city's timezone, stored data has only 6 days left, so it is treated as stale and refetched even if under 3 hours old.
- **`forecast_fetch.has_marine`.** Distinguishes "inland, no sea data" from "never fetched", because inland locations have no marine rows.
- **Geocoding is cached forever.** A city's coordinates do not change. Keyed by what the user typed (`paris|fr`).
- **Scoring is pure functions.** No I/O, so the logic is readable on its own and thresholds can change without touching code. Indoor sightseeing is derived from the outdoor score (`50 + 0.5 * (100 - outdoor)`), so it is always at least 50 and rises as outdoor weather worsens.
- **Upstream errors are not leaked.** Clients get "Weather provider is unavailable", not Open-Meteo's response.

## What the real data showed

- Marine API returns HTTP 200 with every value `null` for inland points (Paris, Chamonix), not an error. "No surfable coast" is therefore detected by all-null values.
- Open-Meteo gives `snow_depth` only hourly; the client takes the daily maximum.
- Winter sunshine is short, so absolute sunshine hours would never score well. Scoring uses sunshine as a share of daylight.
- Chamonix showed snow-shower weather codes with 0 snowfall on the same day. The forecast does not agree with itself, so skiing relies mainly on snow depth.
- Newquay had 3.4 m waves with 33 km/h wind, which is stormy. Surfing therefore penalises waves that are too big as well as too small.

## Cut, and why

- **Tests.** No automated tests. I checked behaviour by hand against live data (cache hit vs miss timing, simulated outage, ties, inland). If I had another hour, unit tests for `src/scoring/` come first because that is where the logic is.
- **Reasons and labels on scores** ("heavy rain", "Excellent"). Useful for explaining a score, but the brief asked for a ranking.
- **Cross-activity "best activity per day" view.** Derivable from the scores.
- **Background refresh, auth, rate limiting, Docker, front end.** Out of scope for the brief.
- **Generated GraphQL types.** Resolver return shapes are not type-checked against the schema. A mismatch would show up as a runtime GraphQL error. GraphQL Code Generator would fix it.

## Known limitations

- `node:sqlite` is still marked experimental. Node 22 prints an `ExperimentalWarning` at startup; Node 24 does not. I ran the build on both and it works.
- A local SQLite file suits one server process. Several instances would each have their own cache. A real deployment would use Postgres; database code is contained in `src/db/`.
- Two simultaneous first-ever requests for the same new city may both call geocoding. The write is an upsert, so it is harmless.
- Single-flight is confirmed only indirectly (5 concurrent requests returned identical data); I did not count upstream calls.
- Forecast and marine are fetched together, so a failure in either fails the refresh. A marine outage therefore also blocks fresh sightseeing results (stored data is served as stale if it exists). Simple, but a better version would degrade only surfing.
- Thresholds have not been validated by anyone who actually skis or surfs.
