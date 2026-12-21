# AGENTS.md

Instructions for AI coding agents working on Pulso.

## Next.js version

This version of Next.js has breaking changes: APIs, conventions and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code, and heed deprecation notices.

## Context

Pulso is a dashboard and a public JSON API for 10 Chilean economic indicators. The data comes from the Banco Central de Chile API (SI3 `SieteRestWS`). It is deployed on Vercel at https://pulso-cyan-zeta.vercel.app.

Stack: Next.js 16 (App Router, Turbopack), React 19, TypeScript (strict), Tailwind CSS 4, SWR, Chart.js with react-chartjs-2, Vitest with Testing Library, and Playwright.

## The API contract is frozen

Other apps, including a Chrome extension, consume these two endpoints. **Do not change their routes, methods, parameters, HTTP status codes, or the names, types and meaning of their JSON fields. Ask first, even if the change looks backward compatible.**

| Endpoint                               | Statuses      | Success body                                                                               |
| -------------------------------------- | ------------- | ------------------------------------------------------------------------------------------ |
| `GET /api/indicadores`                 | 200, 502      | `IndicadoresSnapshot`: `version`, `autor`, `fecha`, plus one optional `Indicador` per code |
| `GET /api/indicadores/[codigo]/[anio]` | 200, 400, 502 | `SerieHistorica`: `codigo`, `nombre`, `unidad_medida`, `serie: { fecha, valor }[]`         |

- `Indicador` is `{ codigo, nombre, unidad_medida, fecha, valor }`.
- Every error body is `{ "error": string }`.
- `codigo` must be one of `INDICADOR_CODIGOS`.
- `anio` must be 4 digits, from 1970 to the current year.

The types live in `types/indicador.ts`. Changing them changes the contract. [docs/api.md](docs/api.md) is the reference that clients read: the meaning of `fecha` per cadence ("today" is the day in Chile, `America/Santiago`: compute it with `lib/fecha-chile.ts`, never from `new Date()` in UTC, or the UF of tomorrow leaks in at night; DBO-1415), the values of `unidad_medida`, what happens with missing data and the change policy (incompatible changes go into a new endpoint or version, never into an existing one). Keep it in step with any change to the API.

`GET /api/uf/proximos` (200, 502; body `UfProximos` in `types/uf.ts`: `{ serie: { fecha, valor }[] }`) is newer and not part of the frozen table, but other apps may consume it too: do not break it, and add rather than change. `lib/uf-proximos.ts` only serves the new monthly table (10th to 9th) once the Banco Central's data shows it (the 10th differs from the 9th), so its padding is never served as published values. `GET /api/calendario` (200, 400; body `Hito[]` in `types/calendario.ts`) is also outside the frozen table and may also be consumed by other apps: do not break it, and add rather than change. Its dates live in `data/calendario-hitos.ts`: copy them only from the official source named in `fuente`, never compute or guess them.

The contract tests (`*.contract.test.ts`, with their fixtures in `app/api/indicadores/_contract/`) pin it down. They mock only the global `fetch`. Modify them only with explicit approval: every other change must pass them as they are.

## Commands

Run all of these before you consider a change done:

```bash
npm run lint
npx tsc --noEmit
npm run test
npm run test:e2e   # builds and starts the app; first run needs `npx playwright install chromium`
npm run build
```

Other scripts: `npm run dev`, `npm run format`, `npm run format:check`, `npm run test:watch`.

## Always

- Keep `BCENTRAL_USER` and `BCENTRAL_PASS` on the server: `lib/` and route handlers only.
- Call the Banco Central only from server code, through `lib/bcentral-client.ts`. Client components fetch `/api/indicadores*` through the hooks in `hooks/`.
- Keep the per-indicator fallback in `lib/indicadores-snapshot.ts`: if one series fails, the others are still served, and the failed one falls back to its last good value.
- Keep strict TypeScript. No `any`, and no disabled type or lint checks.
- Add or update tests next to the code you change (`*.test.ts` / `*.test.tsx`). Unit tests mock `fetch` and must never hit the real Banco Central API.
- Keep the caching policy (decision D4). Each Banco Central series is cached with `unstable_cache` in `getSerieHistorica` (`lib/bcentral-client.ts`): 1 hour for daily series (`frecuencia: 'diaria'`, codes ending in `.D`), 6 hours for monthly ones (`'mensual'`, `.M`) and 7 days when `lastdate` is in a closed year. The `fetch` itself uses `cache: 'no-store'`, because the Banco Central sends errors with HTTP 200 and the `fetch` Data Cache would keep them for the whole TTL; `unstable_cache` only stores results that passed validation, so an error is never cached. `use cache` was not chosen because it requires enabling `cacheComponents` for the whole app.
- Keep the API routes dynamic, without `force-static` or `revalidate`. Their 200 responses send `Cache-Control: public, s-maxage=<ttl>, stale-while-revalidate=<ttl>` (1 hour for the snapshot and the UF ahead; the series TTL for the history; 1 day for the calendar) and their 400 and 502 responses send `no-store`.
- Accept the data age that `stale-while-revalidate` allows (decision, December 2026). With `stale-while-revalidate` equal to the TTL, the CDN may serve a response up to about twice the TTL old (about 2 hours for the snapshot and the daily series) while it revalidates in the background, and `unstable_cache` also serves a stale entry while it refreshes it. This is accepted: do not shorten `stale-while-revalidate` to enforce a strict 1-hour limit without asking.
- Keep `export const revalidate = 3600` in `app/page.tsx` equal to `TTL_SERIE_DIARIA` in `lib/bcentral-client.ts`. Next.js needs a static literal there, so they are synced by hand.
- Keep the inline script `SCRIPT_AVISO_EXTENSION` (`lib/aviso-extension.ts`, rendered at the start of `<body>` in `app/layout.tsx`): it hides the extension banner before the first paint when it was closed or when the browser cannot install the extension (mobile, or not a desktop Chromium). It is the only place where that detection runs; `useAvisoExtension` reads the attribute it leaves on `<html>`. If a Content-Security-Policy is ever added, this script needs a nonce or a hash, or it will be blocked: the closed banner will flash again and mobile visitors will see the banner.
- Before opening a pull request that touches `app/api/**`, `types/indicador.ts`, `lib/bcentral-client.ts`, `lib/indicadores-snapshot.ts` or a `*.contract.test.ts`, run the `contract-guardian` subagent on the diff (`git diff main...HEAD`) and resolve or report any risk it finds. Claude Code users can run `/verify` for the five commands above.
- Keep the UTM parameters of the extension banner's link (`utm_source=pulso&utm_medium=web&utm_campaign=aviso-extension`, see the README): changing them splits the Chrome Web Store statistics.
- Follow the existing conventions:
  - Domain identifiers and UI text are in Spanish (`indicador`, `anio`, `favoritos`).
  - Imports use the `@/` alias.
  - Formatting follows Prettier: single quotes, 100 columns.
- Write commit messages and pull requests in English.
- Follow the workflow in [CONTRIBUTING.md](CONTRIBUTING.md): one Linear issue, one branch, one pull request, the five checks green, squash merge.

## Ask first

- Anything that touches the API contract above.
- Adding, removing or upgrading dependencies.
- Changing environment variables or `.env.example`.
- Changing the caching setup (the TTLs, `unstable_cache`, `revalidate`, `dynamic`, `Cache-Control`, the `fetch` options in `lib/bcentral-client.ts`).
- Changing a Banco Central series code in `lib/bcentral-client.ts`.

## Never

- Use the `NEXT_PUBLIC_` prefix for secrets, or send credentials to the browser, logs or error responses.
- Call `si3.bcentral.cl` from a client component.
- Commit `.env*` files with real values (`.env.example` stays empty).
- Weaken, skip or rewrite existing tests just to make a change pass.
- Add a `LICENSE` file.

## Banco Central API quirks

`lib/bcentral-client.ts` already handles these. Don't undo them. [docs/banco-central.md](docs/banco-central.md) has the series table and the details:

- The body is ISO-8859-1. Decode `arrayBuffer()` with `TextDecoder('iso-8859-1')`, because `response.json()` would corrupt accents.
- Errors come with HTTP 200 and a non-zero `Codigo` in the body.
- Dates come as `DD-MM-YYYY` and values as strings. Only observations with `statusCode === 'OK'` are kept.
- Always send explicit `firstdate` and `lastdate`: without them the API returns the whole history.
- Past the last published date, the API may repeat the last value with status `OK`.

## Map

```
app/
  page.tsx                          Home: server-side snapshot passed to SWRConfig fallback
  layout.tsx                        Fonts, metadata, Vercel Analytics
  api/indicadores/route.ts          GET snapshot of the 10 indicators
  api/indicadores/[codigo]/[anio]/  GET one indicator's series for one year
  api/uf/proximos/                  GET the UF values already published after today
  api/calendario/                   GET upcoming economic milestones (?desde=YYYY-MM-DD)
  dev/ui/                           Component showcase, 404 in production
  error.tsx, loading.tsx, not-found.tsx, opengraph-image.tsx, robots.ts, sitemap.ts
components/                         DashboardHome, IndicatorCard, HistoryChart, Converter, ExtensionBanner and UI primitives
hooks/                              useIndicadores, useIndicadorHistory, useFavoritos, useAvisoExtension
lib/
  aviso-extension.ts                Extension banner storage key and its pre-paint inline script
  bcentral-client.ts                Banco Central client and series codes
  indicadores-snapshot.ts           Snapshot builder with the in-memory per-indicator fallback
  uf-proximos.ts                    Published-UF window (monthly table, Chile time) for /api/uf/proximos
  format.ts                         CLP, US dollar, percentage and date formatting (es-CL)
  fecha-chile.ts                    Today and the current year in Chile (America/Santiago) for API date cutoffs
  local-storage-store.ts            Shared localStorage store for useSyncExternalStore (favorites, banner)
types/indicador.ts                  Indicator codes and API types
types/uf.ts                         UfProximos, the body of /api/uf/proximos
types/calendario.ts                 Hito and HITO_TIPOS, the body of /api/calendario
data/calendario-hitos.ts            Milestone dates copied from official sources, updated by hand once a year
proxy.ts                            Returns 404 for /dev/ui in production
CONTRIBUTING.md                     How to contribute: Linear issue, branch, pull request, checks, squash merge
.nvmrc                              Node.js 24, used by CI and matching engines.node (24.x) and Vercel
next.config.ts                      Security headers for every route; no x-powered-by
e2e/                                Playwright tests; mocks.ts mocks /api/indicadores* in the browser
public/                             Favicons and privacy.html (privacy policy for the Chrome extension)
docs/                               Internal documentation (English): architecture.md, api.md, banco-central.md,
                                    decisions.md, and images/ (the README screenshot)
.github/workflows/ci.yml            CI on pull requests and pushes to main: Lint, Type check, Unit tests, E2E tests, Build
.github/dependabot.yml              Weekly npm and GitHub Actions updates; minor and patch grouped, next with eslint-config-next
.github/pull_request_template.md    PR template: summary, Linear issue, checks, API contract impact
.husky/pre-commit                   Runs lint-staged (ESLint and Prettier)
.claude/                            Claude Code: shared permissions (settings.json), /verify command, contract-guardian subagent
```
