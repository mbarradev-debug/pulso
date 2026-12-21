# Decisions

Short records of the decisions that shape Pulso, newest last. Each one says what was decided and why. Changing any of them needs the owner's approval.

## Banco Central instead of mindicador.cl

**Decision:** get all data from the Banco Central SI3 API.
**Why:** mindicador.cl, the original source, responded intermittently. The Banco Central is the primary source of these figures. Indicators with no Banco Central series were dropped instead of adding a third source, which left 10. The cost is one request per series instead of one for all, which the cache absorbs.

## The API contract is frozen

**Decision:** `GET /api/indicadores` and `GET /api/indicadores/{codigo}/{anio}` keep their routes, methods, parameters, status codes and JSON fields (names, types and meaning).
**Why:** other apps consume them, including the Chrome extension, and they cannot be updated in step with Pulso. Contract tests pin the contract, and they change only with explicit approval. See [api.md](api.md).

## D1: history errors are JSON and are not cached

**Decision:** the history endpoint returns its 400 and 502 errors as `{ "error": … }` JSON with `Cache-Control: no-store`.
**Why:** this is the documented behavior. A static route configuration once made production cache errors and answer some of them as `text/plain`. Restoring it is a fix, not a contract change.

## D2: error messages are generic

**Decision:** 502 bodies carry a fixed message; details (series code, Banco Central `Codigo`) go only to the server log, and the request URL is never logged.
**Why:** the URL holds the credentials, and the internal details help nobody outside. The Chrome extension only checks the status code, so the text of `error` can change.

## D3: Node.js 24 everywhere

**Decision:** CI, `.nvmrc`, `engines.node` (`24.x`), `@types/node` and Vercel all use Node.js 24.
**Why:** one version avoids differences between local runs, CI and production.

## D4: cache TTL by series frequency

**Decision:** 1 hour for daily series, 6 hours for monthly ones and 7 days for closed years in the history endpoint. The current year uses its frequency's TTL.
**Why:** the previous single 5-minute window was far shorter than how often the data changes. The audit estimated about 11,500 Banco Central calls a day with it, and about 325 with these TTLs (−97 %).

## Caching without `force-static`

**Decision:** both API routes are dynamic. Caching lives in `unstable_cache` (series) and in `Cache-Control` (CDN). The home declares `revalidate = 3600`.
**Why:** a static route is prerendered at build time. When the build could not reach the Banco Central, Next.js marked the snapshot route `revalidate: 0` for the whole deploy, and the home inherited a one-year cache. Dynamic routes with explicit headers do not depend on the build.

## `unstable_cache` without caching errors

**Decision:** the `fetch` to the Banco Central uses `cache: 'no-store'`, and `getSerieHistorica` caches its validated result with `unstable_cache`.
**Why:** the Banco Central reports errors with HTTP 200, so the `fetch` Data Cache would keep an error for the whole TTL (7 days for a closed year). `unstable_cache` stores only returned values, so an error is retried on the next call. In Next.js 16.5, `unstable_cache` is not deprecated; `use cache` was not chosen because it requires enabling `cacheComponents` for the whole app.

## Data up to about 2 hours old

**Decision:** `stale-while-revalidate` equals the TTL, and this is accepted.
**Why:** the CDN can serve a response up to about twice the TTL old while it revalidates (about 2 hours for the snapshot and daily series), and `unstable_cache` serves a stale entry while it refreshes it. In exchange, users rarely wait for the Banco Central. Shortening `stale-while-revalidate` to enforce a strict 1-hour limit requires asking first.

## D5: copper is not in the converter

**Decision:** the converter offers only indicators in `Pesos` (and shows percentages without converting). Copper, in US dollars, is excluded by that unit rule.
**Why:** multiplying pesos by a price in dollars gives a meaningless number. The copper card shows `US$` with two decimals.

## D8: indicator names keep their missing accents

**Decision:** `nombre` values such as `Dolar observado` and `Indice de valor promedio (IVP)` are not corrected.
**Why:** they are values returned by the API, and the contract is frozen.

## No CORS headers

**Decision:** the API sends no `Access-Control-*` headers.
**Why:** the contract does not include them, and no known consumer needs them.

## No license

**Decision:** the repository has no `LICENSE` file.
**Why:** the owner's choice. Do not add one.

## Data dates are formatted in UTC

**Decision:** observation dates are formatted with `timeZone: 'UTC'`; instants keep `America/Santiago`. Unit tests run with `TZ=America/Santiago`.
**Why:** the API sends calendar days as midnight UTC, which is still the previous day in Chile. CI runs in UTC and would not catch this, so `vitest.config.ts` sets the Chile time zone for every unit test.

## Inline script for the extension banner

**Decision:** an inline script at the start of `<body>` hides the extension banner before the first paint when the user closed it, or when the browser cannot install the extension (mobile, or not a desktop Chromium).
**Why:** the server cannot read `localStorage`. Rendering the banner only on the client would push the page down for everyone who has not closed it, so the server always sends it and the script hides it early. **If a Content-Security-Policy is ever added, this script needs a nonce or a hash**, or the closed banner will flash again and mobile visitors will see it.

## Other decisions

- **D6:** internal documentation is these four English documents.
- **D7:** CONTRIBUTING.md is translated and simplified to match the real workflow.
- **D9:** `public/privacy.html` stays: it is the Chrome extension's privacy policy.
