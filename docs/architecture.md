# Architecture

Pulso is a Next.js 16 App Router app with two parts: a dashboard at `/` and a public JSON API under `/api/indicadores`. All data comes from the Banco Central de Chile API (see [banco-central.md](banco-central.md)).

## Layers

```
Banco Central SI3 (GetSeries)
  └─ lib/bcentral-client.ts        one series per call, validation, unstable_cache
      └─ lib/indicadores-snapshot.ts  10 series in parallel, per-indicator fallback
          ├─ app/api/indicadores/route.ts              GET snapshot
          └─ app/page.tsx                              server snapshot for the home
      └─ app/api/indicadores/[codigo]/[anio]/route.ts  GET one year of one series
hooks/ (SWR, browser)  →  /api/indicadores*  →  components/
```

- **Server only:** `lib/bcentral-client.ts`, `lib/indicadores-snapshot.ts` and the route handlers. They are the only code that reads `BCENTRAL_USER` and `BCENTRAL_PASS`.
- **Browser:** the hooks in `hooks/` fetch `/api/indicadores` and `/api/indicadores/{codigo}/{anio}`. No client code calls `si3.bcentral.cl`.

## Banco Central client

`lib/bcentral-client.ts` exports plain functions, not a class:

- `getSerieHistorica(codigo, firstdate, lastdate)`: every `OK` observation in the range, as `{ fecha, valor }` points.
- `getUltimoValor(codigo)`: the latest observation of the last 120 days, as an `Indicador`.
- `getTtlSerieHistorica(codigo, lastdate)`: the cache TTL for a query (see below).
- `fechaISO(date)`: `YYYY-MM-DD` in UTC, the format `firstdate` and `lastdate` need. For "today", use `hoyEnChileISO()` from `lib/fecha-chile.ts` instead: the snapshot window, the current-year history, the `anio` validation and the closed-year TTL all count days and years in Chile (DBO-1415).
- `BancoCentralApiError`: every failure (missing credentials, timeout after 8 s, network error, invalid JSON, non-zero `Codigo`, no `OK` observation) is thrown as this error, with the series code and, when there is one, the Banco Central `Codigo`.

Each indicator maps to a series code, a display name, a unit (`Pesos`, `Porcentaje` or `Dolar`) and a frequency (`diaria` or `mensual`). The table is in [banco-central.md](banco-central.md).

## Snapshot and fallback

`obtenerSnapshot()` in `lib/indicadores-snapshot.ts` calls `getUltimoValor` for the 10 indicators in parallel. Each indicator is independent:

- On success, the value is stored in an in-memory `Map` as the last good value.
- On failure, the error is logged (series code and `Codigo`, never the URL) and the last good value is used, if the instance has one.
- An indicator with no value at all is left out of the snapshot.
- If no indicator has a value, `obtenerSnapshot()` returns `null`: the API answers 502 and the home renders without initial data.

The `Map` lives in the server instance's memory. It is lost on a cold start and is not shared between instances.

## Caching

Three layers, from the Banco Central outward:

1. **Series cache (`unstable_cache`).** `getSerieHistorica` caches each `codigo` + date range for its TTL: 1 hour for daily series, 6 hours for monthly ones and 7 days when `lastdate` falls in a closed year. The `fetch` to the Banco Central itself uses `cache: 'no-store'`. `unstable_cache` stores only what the function returns, so errors are never cached: the next call queries again. The cache key is fixed: `unstable_cache` receives a bound function, whose source is always `function () { [native code] }`, plus `CLAVE_CACHE_SERIE` (`['bcentral-serie-historica', 'v1']`), so the revalidation error log stays short. Because the key no longer changes with the code, **bump the version (`v1` to `v2`) whenever a change alters what is cached** (for example `nombre` or `unidad_medida` in `SERIES`); otherwise old entries are served until their TTL ends, up to 7 days.
2. **CDN (`Cache-Control`).** Both API routes are dynamic (no `force-static`, no `revalidate`). Their 200 responses send `public, s-maxage=<ttl>, stale-while-revalidate=<ttl>`: 3,600 s for the snapshot, the series TTL for the history. Their 400 and 502 responses send `no-store`.
3. **Home (ISR).** `app/page.tsx` declares `export const revalidate = 3600`, a literal kept equal to `TTL_SERIE_DIARIA` by hand.

Because `stale-while-revalidate` equals the TTL and `unstable_cache` also serves stale entries while it refreshes them, a response can be up to about twice the TTL old (about 2 hours for daily data). This is an accepted decision ([decisions.md](decisions.md)).

## Home page

- `app/page.tsx` is a Server Component. It calls `obtenerSnapshot()` and passes the result to `SWRConfig` as `fallback`, so the first render and hydration use the same data.
- `components/DashboardHome.tsx` (client) renders the extension banner, the indicator grid, the featured chart and the converter.
- `useIndicadores` revalidates the snapshot on focus, with a 60-second deduping interval.

### Indicator cards

`IndicatorCard` formats the value by unit with `formatValorPorUnidad` (`lib/format.ts`):

- `Pesos`: CLP without decimals (`$41.518`).
- `Porcentaje`: two decimals with a sign (`-0,20%`).
- `Dolar` (copper): US dollars with two decimals (`US$5,58`).

### History chart

- `HistoryChart` is loaded with `next/dynamic` and `ssr: false`, so Chart.js is not part of the initial JavaScript. `HistoryChartPlaceholder` reserves the same height while it loads.
- `useIndicadorHistory` requests the anchor year and the two previous years (three calls to the history endpoint) and merges them. The anchor is the indicator's latest `fecha`; its year is taken in UTC.
- Ranges are 1M, 1A and 2A. A range with fewer than 3 points is hidden, except 1A.
- Data dates are calendar days sent as midnight UTC. The axis and the tooltip format them in UTC (`formatFechaDato`, `formatFechaDatoCorta`). Instants, such as the snapshot's "Actualizado", are formatted in `America/Santiago` (`formatFecha`).

### Converter

`Converter` converts between CLP and indicators whose unit is `Pesos`. Percentage indicators are shown without conversion. Indicators in other units, today only copper, are not offered.

### Favorites

`useFavoritos` stores favorite codes in `localStorage` under `pulso.favoritos` (a JSON array). Favorites are shown first and can be filtered. Changes in another tab are picked up through the `storage` event.

### Extension banner

`ExtensionBanner` invites users to install the Chrome extension. Closing it stores `'1'` under `pulso.aviso-extension-cerrado` (`useAvisoExtension`).

- The server cannot read `localStorage`, so the banner is always in the HTML. Users who did not close it see it without any layout shift.
- An inline script, `SCRIPT_AVISO_EXTENSION` in `lib/aviso-extension.ts`, runs at the start of `<body>` before the first paint. If the banner was closed, it sets `data-aviso-extension-cerrado` on `<html>`, and a CSS rule in `app/globals.css` hides the banner. React removes it on hydration.
- The same script detects whether the browser can install the extension: a desktop Chromium (the `Chromium` brand in `navigator.userAgentData`, or `Chrome/` in the user agent) that is not mobile (`userAgentData.mobile`, or Android, iPhone, iPad and the like in the user agent). If not, it sets `data-aviso-extension-incompatible` on `<html>`, the same CSS rule hides the banner, and `useAvisoExtension` reads that attribute so React does not render it after hydration. Mobile visitors and Firefox or Safari users never see it, without a flash.
- The banner's link carries `utm_source=pulso&utm_medium=web&utm_campaign=aviso-extension` (see the README).
- If a Content-Security-Policy is ever added, this script needs a nonce or a hash.

Both preferences use the shared store in `lib/local-storage-store.ts` (`crearStoreLocal`), built for `useSyncExternalStore`.

## Other routes and files

- `public/privacy.html`: static privacy policy for the Chrome extension, linked from its store listing. Served at `/privacy.html`.
- `app/dev/ui`: component showcase. `proxy.ts` returns 404 for it in production.
- `next.config.ts`: security headers on every route (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`) and no `X-Powered-By`.
- `app/error.tsx`, `loading.tsx`, `not-found.tsx`, `opengraph-image.tsx`, `robots.ts`, `sitemap.ts`: standard App Router files.

## Tests

- Unit and component tests (Vitest, jsdom) mock `fetch` and never call the Banco Central. They run with `TZ=America/Santiago`, set in `vitest.config.ts`, so date bugs that only show in Chile also fail in CI.
- Contract tests (`*.contract.test.ts`) pin the API contract.
- End-to-end tests (Playwright) build and start the app and mock `/api/indicadores*` in the browser.
- A daily Smoke workflow sends read-only requests to production.
