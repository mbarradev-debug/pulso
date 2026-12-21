# Pulso

[![CI](https://github.com/mbarradev-debug/pulso/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/mbarradev-debug/pulso/actions/workflows/ci.yml?query=branch%3Amain)

A dashboard and JSON API for Chile's main economic indicators, with data from the Banco Central de Chile.

**Live app:** https://pulso-cyan-zeta.vercel.app

Pulso is for anyone who needs today's UF, dollar or inflation figure without digging through official statistics portals. It is also a small API that other apps can consume, including the [Pulso UF y Dólar](https://chromewebstore.google.com/detail/pulso-uf-y-d%C3%B3lar/opakpmmcepebnccjjkhkgioopeadgihp) Chrome extension.

![Pulso dashboard](docs/images/dashboard-screenshot.jpg)

## Features

- Latest value of 10 indicators, loaded on the server and refreshed in the browser.
- History chart for the selected indicator with 1M, 1A (1 year) and 2A (2 years) ranges.
- Favorites, saved in the browser's `localStorage`, shown first and filterable.
- Converter between Chilean pesos (CLP) and the indicators measured in pesos. Percentages are shown without conversion, and copper (in US dollars) is not offered.
- If one indicator fails to load, the others keep working; the server falls back to the last good value it has in memory.
- A static privacy policy for the Chrome extension at [`/privacy.html`](https://pulso-cyan-zeta.vercel.app/privacy.html).
- A banner that invites visitors to install the Chrome extension. It is shown only in desktop Chromium browsers (Chrome, Edge, Brave and the like), where the extension can be installed, and stays closed once dismissed. See [Extension links and UTM](#extension-links-and-utm).

The UI is in Spanish.

### Supported indicators

| Code             | Indicator                            | Unit       | Frequency     |
| ---------------- | ------------------------------------ | ---------- | ------------- |
| `uf`             | Unidad de Fomento                    | Pesos      | Daily         |
| `ivp`            | Índice de Valor Promedio             | Pesos      | Daily         |
| `dolar`          | Observed US dollar                   | Pesos      | Business days |
| `euro`           | Euro                                 | Pesos      | Business days |
| `ipc`            | Consumer price index, monthly change | Percentage | Monthly       |
| `utm`            | Unidad Tributaria Mensual            | Pesos      | Monthly       |
| `imacec`         | Imacec, year-over-year change        | Percentage | Monthly       |
| `tpm`            | Monetary policy rate                 | Percentage | Daily         |
| `libra_cobre`    | Copper price per pound               | US dollars | Business days |
| `tasa_desempleo` | Unemployment rate                    | Percentage | Monthly       |

The Banco Central series code behind each indicator is in `lib/bcentral-client.ts`.

## API

The endpoints are public, read-only and return JSON. [docs/api.md](docs/api.md) is the full contract, including what each `fecha` means and the change policy. Data from the Banco Central is cached according to how often each series changes: up to 1 hour for daily series (UF, IVP, dollar, euro, TPM, copper), up to 6 hours for monthly ones (IPC, UTM, Imacec, unemployment rate) and up to 7 days for past years in the history endpoint. Error responses are never cached (`Cache-Control: no-store`).

### `GET /api/indicadores`

Latest value of every indicator.

```bash
curl https://pulso-cyan-zeta.vercel.app/api/indicadores
```

```json
{
  "version": "2.0",
  "autor": "Banco Central de Chile",
  "fecha": "2026-12-11T16:55:40.323Z",
  "uf": {
    "codigo": "uf",
    "nombre": "Unidad de fomento (UF)",
    "unidad_medida": "Pesos",
    "fecha": "2026-12-11T00:00:00.000Z",
    "valor": 41517.96
  },
  "dolar": {
    "codigo": "dolar",
    "nombre": "Dolar observado",
    "unidad_medida": "Pesos",
    "fecha": "2026-12-11T00:00:00.000Z",
    "valor": 1029.09
  }
}
```

The example is shortened. The response has one key per indicator code; a key is missing if that indicator could not be loaded and there was no cached value for it.

- `fecha` at the top level is when the snapshot was built. Inside each indicator it is the date of the observation.
- `200`: at least one indicator is available.
- `502`: no indicator is available. Body: `{ "error": "..." }`.

### `GET /api/indicadores/{codigo}/{anio}`

Every observation of one indicator in one calendar year. For the current year the series ends today.

```bash
curl https://pulso-cyan-zeta.vercel.app/api/indicadores/dolar/2025
```

```json
{
  "codigo": "dolar",
  "nombre": "Dolar observado",
  "unidad_medida": "Pesos",
  "serie": [
    { "fecha": "2025-01-02T00:00:00.000Z", "valor": 996.46 },
    { "fecha": "2025-01-03T00:00:00.000Z", "valor": 999.84 }
  ]
}
```

- `codigo`: one of the codes in the table above.
- `anio`: four digits, from 1970 to the current year.
- `200`: the series. Days without data are left out.
- `400`: invalid `codigo` or `anio`. Body: `{ "error": "..." }`.
- `502`: the Banco Central request failed. Body: `{ "error": "..." }`.

### `GET /api/uf/proximos`

The UF values already published for the days after today (Chile time). The Banco Central publishes a new table by the 9th of each month (once the IPC is out), covering the 10th to the 9th of the next month. From the 10th the series reaches the 9th of the next month; from the 1st to the 9th it reaches the 9th of the current month, plus the new table as soon as it is published. It can be empty on the 9th, before that publication.

```bash
curl https://pulso-cyan-zeta.vercel.app/api/uf/proximos
```

```json
{
  "serie": [
    { "fecha": "2026-12-21T00:00:00.000Z", "valor": 41560.12 },
    { "fecha": "2026-12-22T00:00:00.000Z", "valor": 41564.83 }
  ]
}
```

- `200`: the series, which can be empty.
- `502`: the Banco Central request failed. Body: `{ "error": "..." }`.

### `GET /api/calendario`

Upcoming economic milestones: the Banco Central's monetary policy meetings (`rpm`) and reports (`ipom`), and its financial policy meetings (`rpf`) and reports (`ief`). Each one has its official source. The IPC release dates will be added when the INE publishes its 2027 calendar.

```bash
curl "https://pulso-cyan-zeta.vercel.app/api/calendario?desde=2027-01-01"
```

```json
[
  {
    "fecha": "2027-01-26T00:00:00.000Z",
    "tipo": "rpm",
    "titulo": "Reunión de Política Monetaria (25 y 26 de enero)",
    "fuente": "https://www.bcentral.cl/en/web/banco-central/news-and-publications/press/monetary-and-financial-policy-calendar"
  }
]
```

- `desde`: optional `YYYY-MM-DD`; by default, today in Chile.
- `200`: the milestones on or after `desde`, which can be an empty list.
- `400`: invalid `desde`. Body: `{ "error": "..." }`.

#### Updating the calendar

The calendar is a data file, `data/calendario-hitos.ts`, updated by hand once a year:

1. The Banco Central publishes the next year's calendar of meetings and reports around September or October ("Calendario de Política Monetaria y Financiera" on bcentral.cl). The INE publishes its release calendar near the end of the year.
2. Copy each date from the official page, never from a third-party site, and set `fuente` to its URL. For a two-day meeting, `fecha` is the second day.
3. Update the expected dates in `data/calendario-hitos.test.ts` and run the checks.

### Extension links and UTM

Pulso and the Chrome extension tag the links between them, so each side can tell how many visits the other one sends:

| Link                                      | Parameters                                                     | Where it is measured                                            |
| ----------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------- |
| Pulso's banner → Chrome Web Store listing | `utm_source=pulso&utm_medium=web&utm_campaign=aviso-extension` | Chrome Web Store Developer Dashboard → Analytics, by UTM source |
| Extension → Pulso                         | `utm_source=extension` (defined in the extension's repository) | Pulso's Vercel Analytics, where the plan shows UTM parameters   |

The banner's link is in `components/ExtensionBanner.tsx`. Keep these values stable: changing them splits the statistics.

## Stack

- [Next.js 16](https://nextjs.org) (App Router, Turbopack) and React 19
- TypeScript in strict mode
- Tailwind CSS 4
- [SWR](https://swr.vercel.app) for client-side fetching
- Chart.js with react-chartjs-2
- Vitest and Testing Library for unit and component tests, Playwright for end-to-end tests
- ESLint, Prettier, Husky and lint-staged
- Vercel for hosting, with Vercel Analytics

## Running locally

You need Node.js 24 and npm. The version is pinned in `.nvmrc`, so with nvm you can run `nvm use`. CI and Vercel use the same version.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Then open http://localhost:3000.

### Environment variables

| Variable        | Description                |
| --------------- | -------------------------- |
| `BCENTRAL_USER` | Banco Central API user     |
| `BCENTRAL_PASS` | Banco Central API password |

Both are read only on the server. Never give them a `NEXT_PUBLIC_` prefix, because that would ship them to the browser.

Without credentials the app still starts, but the dashboard shows "No se pudieron cargar los indicadores".

### Getting Banco Central credentials

1. Go to the [Banco Central statistics API page](https://si3.bcentral.cl/Siete/es/Siete/API) and click **Registrarse**.
2. Create an account.
3. Put the account's user and password in `.env.local`.

A few quirks of this API are handled in `lib/bcentral-client.ts`:

- Responses are encoded as ISO-8859-1, not UTF-8.
- Errors come back with HTTP status 200 and a non-zero `Codigo` in the body.
- Dates use the `DD-MM-YYYY` format and values come as strings.
- Days without data are marked `ND`, or left out, depending on the series.
- When a request reaches past the last published date, the last value can be repeated with status `OK`.

## Scripts

| Script                 | What it does                      |
| ---------------------- | --------------------------------- |
| `npm run dev`          | Development server                |
| `npm run build`        | Production build                  |
| `npm run start`        | Serve the production build        |
| `npm run lint`         | ESLint                            |
| `npm run format`       | Format with Prettier              |
| `npm run format:check` | Check formatting without writing  |
| `npm run test`         | Unit and component tests (Vitest) |
| `npm run test:watch`   | Vitest in watch mode              |
| `npm run test:e2e`     | End-to-end tests (Playwright)     |

## Tests

```bash
npm run test
npx playwright install chromium   # once, before the first E2E run
npm run test:e2e
```

Unit tests mock `fetch`, so they never call the Banco Central. The end-to-end tests build and start the app, then mock the `/api/indicadores` routes in the browser, so they don't need credentials either.

## CI and deployment

Every pull request to `main` and every push to `main` runs GitHub Actions with five jobs: Lint, Type check, Unit tests, E2E tests and Build. Build first resolves the dependencies with `npm install --dry-run`, as Vercel does, so a peer dependency conflict fails CI instead of only the Vercel deploy. The badge at the top shows the status of `main`.

A daily Smoke workflow (`.github/workflows/smoke.yml`) sends three read-only GET requests to production and checks the status, `Content-Type` and JSON shape of both endpoints. You can run it from the Actions tab (Smoke → Run workflow) or locally with `node scripts/smoke.mjs` (set `BASE_URL` to point it elsewhere).

A Husky pre-commit hook runs ESLint and Prettier on the staged files.

The app is deployed on Vercel through its Git integration, and `main` is the production branch. `BCENTRAL_USER` and `BCENTRAL_PASS` are set as environment variables in the Vercel project.

## Documentation

Internal documentation, in English, lives in [`docs/`](docs):

- [Architecture](docs/architecture.md): layers, caching, the home page and its components.
- [API](docs/api.md): the API contract in detail: what `fecha` means for each indicator (and that "today" is the day in Chile), units, missing data, the change policy, examples, errors and caching.
- [Banco Central](docs/banco-central.md): credentials, series codes and the quirks of its API.
- [Decisions](docs/decisions.md): what was decided and why.

To propose a change, read [CONTRIBUTING.md](CONTRIBUTING.md). [AGENTS.md](AGENTS.md) has the rules for AI coding agents working on this repository.

## Data source

All data comes from the [Banco Central de Chile](https://www.bcentral.cl) statistics database (BDE) through its public API. Pulso is an independent project and is not affiliated with or endorsed by the Banco Central de Chile.
