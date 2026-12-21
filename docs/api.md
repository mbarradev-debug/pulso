# API

Pulso exposes public, read-only JSON endpoints. Other apps depend on them, including the Pulso UF y Dólar Chrome extension. The contract of `GET /api/indicadores` and `GET /api/indicadores/{codigo}/{anio}` **is frozen**:

- Routes, methods, parameters and status codes do not change.
- JSON field names, types and meaning do not change.

The README has a short summary of the API. This document is the reference. The types live in `types/indicador.ts` (and `types/uf.ts` for `/api/uf/proximos`), and the contract tests (`app/api/indicadores/**/*.contract.test.ts`) pin the two frozen endpoints: they fail if a field is renamed, added or removed, or if a status code or the error body changes.

Base URL: `https://pulso-cyan-zeta.vercel.app`

## Change policy

- An incompatible change (renaming or removing a field, changing a type, a status code or the meaning of a value, such as what `fecha` means) never goes into an existing endpoint. It goes into a new endpoint or a new version, and the old one keeps working.
- A new endpoint is added next to the existing ones, as `/api/uf/proximos` was. Once documented here, it follows the same rule.
- Changes that affect the Chrome extension are coordinated with it before they ship.
- Things clients must not rely on: the text of `error`, the order of keys, and the exact `fecha` at the top level of the snapshot.

## Dates

Every `fecha` inside an `Indicador` or a `serie` is a calendar day sent as midnight UTC (`2026-12-11T00:00:00.000Z`). It is not an instant: format it in UTC, or in Chile it shows the previous day. What that day means depends on the cadence of the series:

| Cadence | Codes                                              | `fecha` is                                                                                                      |
| ------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Daily   | `uf`, `ivp`, `dolar`, `euro`, `tpm`, `libra_cobre` | The day the value applies to. Days without publication (weekends, holidays) are absent.                         |
| Monthly | `ipc`, `utm`, `imacec`, `tasa_desempleo`           | The 1st of the month the value refers to: `ipc` dated `2026-11-01` is November's change, published in December. |

### Why the UF can come dated tomorrow

The UF is published in advance, in monthly tables that run from the 10th to the 9th of the next month (see `/api/uf/proximos`). The snapshot takes the latest value up to **today in UTC**, and the history of the current year ends **today in UTC**. Chile is 3 hours behind UTC in summer (4 in winter), so from 21:00 (20:00 in winter) until midnight in Chile, "today in UTC" is already tomorrow, and the snapshot serves tomorrow's UF, which is already official. For example, on 11 December 2026 at night the snapshot returned `uf.fecha` `2026-12-12T00:00:00Z`. During the rest of the day it is today's UF.

This is a time zone bug, not a design choice: "today" should be the day in Chile. Fixing it changes what the snapshot returns between 21:00 and midnight, which is a contract change, so it waits for an explicit decision (Linear DBO-1415). Until then, clients should read `fecha` and not assume the snapshot's UF is today's; to get the UF of a given day, pick the item with that `fecha` from the history or from `/api/uf/proximos`.

## Units

`unidad_medida` takes exactly these values, without accents:

| Value        | Codes                                    |
| ------------ | ---------------------------------------- |
| `Pesos`      | `uf`, `ivp`, `dolar`, `euro`, `utm`      |
| `Porcentaje` | `ipc`, `imacec`, `tpm`, `tasa_desempleo` |
| `Dolar`      | `libra_cobre` (US dollars per pound)     |

`nombre` values also have no accents in some cases (`Dolar observado`, `Indice de valor promedio (IVP)`). They come from Pulso, not from the Banco Central, and do not change.

## Missing data

- An indicator that cannot be loaded is **left out** of the snapshot: its key is missing. It is never `null` and never a placeholder such as `"N/D"`.
- Only observations the Banco Central marks `OK` are served, so a day or month without data is absent from a `serie`, not present with an empty value.
- `valor` is a JSON number. Pulso converts the Banco Central's text with `Number()` and does not check the result, so a non-numeric value marked `OK` would arrive as `null` (`NaN` in JSON). This has not been seen, but a client should still check that `valor` is a finite number before showing it.

## `GET /api/indicadores`

The latest value of every indicator.

### 200

Body: `IndicadoresSnapshot`.

```json
{
  "version": "2.0",
  "autor": "Banco Central de Chile",
  "fecha": "2026-12-12T16:23:17.479Z",
  "uf": {
    "codigo": "uf",
    "nombre": "Unidad de fomento (UF)",
    "unidad_medida": "Pesos",
    "fecha": "2026-12-12T00:00:00.000Z",
    "valor": 41525.97
  },
  "libra_cobre": {
    "codigo": "libra_cobre",
    "nombre": "Libra de cobre",
    "unidad_medida": "Dolar",
    "fecha": "2026-12-11T00:00:00.000Z",
    "valor": 5.5832
  },
  "ipc": {
    "codigo": "ipc",
    "nombre": "Indice de Precios al Consumidor (IPC)",
    "unidad_medida": "Porcentaje",
    "fecha": "2026-11-01T00:00:00.000Z",
    "valor": 0.6
  }
}
```

The example is shortened to three indicators.

| Field                     | Type                       | Meaning                                                                  |
| ------------------------- | -------------------------- | ------------------------------------------------------------------------ |
| `version`                 | string                     | Always `"2.0"`.                                                          |
| `autor`                   | string                     | Always `"Banco Central de Chile"`.                                       |
| `fecha`                   | string (ISO 8601, instant) | When the snapshot was built. With caching, this can be up to ~2 h ago.   |
| `<codigo>`                | `Indicador`, optional      | One key per indicator code. Missing if it could not be loaded at all.    |
| `Indicador.codigo`        | string                     | The indicator code, equal to the key.                                    |
| `Indicador.nombre`        | string                     | Display name. Some names have no accents (`Dolar observado`), by design. |
| `Indicador.unidad_medida` | string                     | `Pesos`, `Porcentaje` or `Dolar`.                                        |
| `Indicador.fecha`         | string (ISO 8601)          | Date of the observation: a calendar day sent as midnight UTC.            |
| `Indicador.valor`         | number                     | The value, in `unidad_medida`.                                           |

- An indicator whose latest request failed is served with the last good value the server instance has in memory. Its `fecha` is the date of that observation.
- An indicator with no good value at all is left out. Clients must treat every indicator key as optional.

### 502

No indicator is available.

```json
{ "error": "No se pudo obtener ningun indicador desde el Banco Central" }
```

## `GET /api/indicadores/{codigo}/{anio}`

Every observation of one indicator in one calendar year.

| Parameter | Rule                                                                                                 |
| --------- | ---------------------------------------------------------------------------------------------------- |
| `codigo`  | One of `uf`, `ivp`, `dolar`, `euro`, `ipc`, `utm`, `imacec`, `tpm`, `libra_cobre`, `tasa_desempleo`. |
| `anio`    | Four digits, from 1970 to the current year.                                                          |

### 200

Body: `SerieHistorica`.

```json
{
  "codigo": "ipc",
  "nombre": "Indice de Precios al Consumidor (IPC)",
  "unidad_medida": "Porcentaje",
  "serie": [
    { "fecha": "2025-01-01T00:00:00.000Z", "valor": 1.1 },
    { "fecha": "2025-02-01T00:00:00.000Z", "valor": 0.4 }
  ]
}
```

- `serie` is `{ fecha, valor }[]`, in the order the Banco Central returns it, which is by ascending date.
- `fecha` is a calendar day sent as midnight UTC. Format it in UTC, or it shows the previous day in Chile.
- Only observations the Banco Central marks `OK` are included; days without data are left out.
- For the current year, the series ends today in UTC, which from 21:00 in Chile (20:00 in winter) is already tomorrow: see [Dates](#dates). The Banco Central may repeat the last published value for later days with status `OK`.
- The series can be empty (`"serie": []`).

### 400

Invalid `codigo` or `anio`. The message says which, for example:

```json
{
  "error": "codigo invalido: bitcoin. Valores soportados: uf, ivp, dolar, euro, ipc, utm, imacec, tpm, libra_cobre, tasa_desempleo"
}
```

```json
{ "error": "anio invalido: 1800. Debe ser un numero de 4 digitos entre 1970 y 2026" }
```

### 502

The Banco Central request failed (timeout, network error, an error `Codigo`, an invalid body or missing server credentials). The message is generic; details go only to the server log.

```json
{ "error": "No se pudo obtener el indicador desde el Banco Central" }
```

## `GET /api/uf/proximos`

The UF values the Banco Central has already published for the days after today. It is a separate endpoint so that the frozen ones above do not change.

The UF is set in advance. Once the INE publishes the IPC (on the 8th, or the previous business day), the Banco Central publishes the daily values from the 10th of that month to the 9th of the next one, by the 9th at the latest. So, counting days in Chile (`America/Santiago`):

- From the 10th to the end of the month, the series runs from tomorrow to the 9th of the next month.
- From the 1st to the 9th, it runs from tomorrow to the 9th of the current month, plus the new table (10th to the 9th of the next month) as soon as the Banco Central has published it. On the 9th, before that publication, the series is empty.

The new table counts as published when the Banco Central's data has the 10th with a value different from the 9th. That check discards padding: past its last publication, the Banco Central may repeat the last value with status `OK`. If the month's IPC was exactly 0.0 %, the new table is flat and looks like padding, so it appears on the 10th. Pulso does not project the UF beyond what is published, and the new table shows up within about an hour of its publication (the daily-series cache).

### 200

Body: `UfProximos` (`types/uf.ts`).

```json
{
  "serie": [
    { "fecha": "2026-12-21T00:00:00.000Z", "valor": 41560.12 },
    { "fecha": "2026-12-22T00:00:00.000Z", "valor": 41564.83 }
  ]
}
```

The values are illustrative.

- `serie` is `{ fecha, valor }[]` in ascending date order, with the same meaning as in the history endpoint: `fecha` is a calendar day sent as midnight UTC, `valor` is in pesos.
- The series can be empty (`"serie": []`), every 9th and whenever the Banco Central has not published a day yet.
- With caching, a response can be up to about 2 hours old, so right after midnight its first item can be today.

### 502

The Banco Central request failed. The message is generic; details go only to the server log.

```json
{ "error": "No se pudo obtener la UF desde el Banco Central" }
```

## `GET /api/calendario`

Upcoming economic milestones in Chile, from a data file in the repository (`data/calendario-hitos.ts`), with the official source of each date. It is a separate endpoint; it does not change the frozen ones.

| Parameter | Rule                                                                                            |
| --------- | ----------------------------------------------------------------------------------------------- |
| `desde`   | Optional. A date `YYYY-MM-DD`; milestones on or after it are returned. Default: today in Chile. |

What it has today: the Banco Central's 2027 calendar ([source](https://www.bcentral.cl/en/web/banco-central/news-and-publications/press/monetary-and-financial-policy-calendar)). The IPC release dates are pending until the INE publishes its 2027 calendar (Linear DBO-1416); the minutes of the meetings are not included.

| `tipo` | Milestone                                                                 |
| ------ | ------------------------------------------------------------------------- |
| `rpm`  | Reunión de Política Monetaria: the Banco Central decides the policy rate. |
| `ipom` | Informe de Política Monetaria.                                            |
| `rpf`  | Reunión de Política Financiera.                                           |
| `ief`  | Informe de Estabilidad Financiera.                                        |
| `ipc`  | IPC release by the INE (reserved, no data yet).                           |

### 200

Body: `Hito[]` (`types/calendario.ts`), in ascending date order.

```json
[
  {
    "fecha": "2027-01-26T00:00:00.000Z",
    "tipo": "rpm",
    "titulo": "Reunión de Política Monetaria (25 y 26 de enero)",
    "fuente": "https://www.bcentral.cl/en/web/banco-central/news-and-publications/press/monetary-and-financial-policy-calendar"
  },
  {
    "fecha": "2027-03-30T00:00:00.000Z",
    "tipo": "rpm",
    "titulo": "Reunión de Política Monetaria (30 de marzo)",
    "fuente": "https://www.bcentral.cl/en/web/banco-central/news-and-publications/press/monetary-and-financial-policy-calendar"
  }
]
```

- `fecha` is a calendar day in Chile sent as midnight UTC, like every other `fecha`. For a two-day meeting it is the second day, when the decision is published; `titulo` names both days.
- `fuente` is the URL of the official publication the date was copied from.
- The list can be empty (`[]`), for example after the last loaded milestone. Clients must accept new `tipo` values.

### 400

Invalid `desde`.

```json
{ "error": "desde invalido: 2027-02-30. Debe ser una fecha YYYY-MM-DD" }
```

## Errors

- Every error body is `{ "error": string }` with `Content-Type: application/json`.
- The text of `error` is for humans and may change. Clients should rely on the status code. The Chrome extension only checks the status.

## Caching

| Response       | `Cache-Control`                                                                                                                                            |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Snapshot, 200  | `public, s-maxage=3600, stale-while-revalidate=3600`                                                                                                       |
| Calendar, 200  | `public, s-maxage=86400, stale-while-revalidate=86400`                                                                                                     |
| UF ahead, 200  | `public, s-maxage=3600, stale-while-revalidate=3600`                                                                                                       |
| History, 200   | `public, s-maxage=<ttl>, stale-while-revalidate=<ttl>`: 3,600 (daily series, current year), 21,600 (monthly series, current year) or 604,800 (closed year) |
| Any 400 or 502 | `no-store`                                                                                                                                                 |

Vercel's CDN consumes `s-maxage` and `stale-while-revalidate`, so a client sees `Cache-Control: public` and an `x-vercel-cache` header (`HIT`, `MISS` or `STALE`).

Data can be up to about twice the TTL old: about 2 hours for daily series and the snapshot. See [architecture.md](architecture.md#caching).

## Other details

- No authentication and no rate limit of Pulso's own.
- No CORS headers: the contract does not include them, so web pages on other origins cannot read the responses from the browser.
- Every response carries the security headers from `next.config.ts`.
