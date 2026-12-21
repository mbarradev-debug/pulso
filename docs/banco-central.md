# Banco Central API

Pulso gets all its data from the Banco Central de Chile statistics database (BDE) through the SI3 REST API (`SieteRestWS`). Only `lib/bcentral-client.ts` calls it, and only from the server.

## Credentials

1. Go to the [Banco Central statistics API page](https://si3.bcentral.cl/Siete/es/Siete/API) and click **Registrarse**.
2. Create an account.
3. Put its user and password in `.env.local` as `BCENTRAL_USER` and `BCENTRAL_PASS` locally, and in the Vercel project's environment variables for deployments.

The credentials travel in the request query string. Never log the request URL, never send it to the browser, and never give these variables a `NEXT_PUBLIC_` prefix. Without them, every call fails with a `BancoCentralApiError` and the API answers 502.

## The request

```
GET https://si3.bcentral.cl/SieteRestWS/SieteRestWS.ashx
    ?user=…&pass=…&function=GetSeries&timeseries=<series code>
    &firstdate=YYYY-MM-DD&lastdate=YYYY-MM-DD
```

- One series per call. The snapshot makes 10 calls, in parallel.
- The client aborts a call after 8 seconds.
- Each `codigo` + date range is cached with `unstable_cache` for its TTL (see [architecture.md](architecture.md#caching)).

## Series

| `codigo`         | Series code                     | Unit         | Frequency | Cache TTL (current year) |
| ---------------- | ------------------------------- | ------------ | --------- | ------------------------ |
| `uf`             | `F073.UFF.PRE.Z.D`              | `Pesos`      | Daily     | 1 h                      |
| `ivp`            | `F073.IVP.PRE.Z.D`              | `Pesos`      | Daily     | 1 h                      |
| `dolar`          | `F073.TCO.PRE.Z.D`              | `Pesos`      | Daily     | 1 h                      |
| `euro`           | `F072.CLP.EUR.N.O.D`            | `Pesos`      | Daily     | 1 h                      |
| `ipc`            | `F074.IPC.VAR.Z.Z.C.M`          | `Porcentaje` | Monthly   | 6 h                      |
| `utm`            | `F073.UTR.PRE.Z.M`              | `Pesos`      | Monthly   | 6 h                      |
| `imacec`         | `F032.IMC.V12.Z.Z.2018.Z.Z.0.M` | `Porcentaje` | Monthly   | 6 h                      |
| `tpm`            | `F022.TPM.TIN.D001.NO.Z.D`      | `Porcentaje` | Daily     | 1 h                      |
| `libra_cobre`    | `F019.PPB.PRE.100.D`            | `Dolar`      | Daily     | 1 h                      |
| `tasa_desempleo` | `F049.DES.TAS.INE9.10.M`        | `Porcentaje` | Monthly   | 6 h                      |

- The frequency matches the suffix of the series code: `.D` daily, `.M` monthly. A query whose `lastdate` is in a closed year is cached for 7 days, whatever the frequency.
- Daily series only have values on the days they are published: the dollar, euro and copper skip weekends and holidays.
- `ipc` is the monthly percentage change. `imacec` is the year-over-year change with 2018 as reference. A similar Imacec code (`…IND…`) is the index level (~100–115), not a percentage; do not confuse them.
- `libra_cobre` is in US dollars per pound, not pesos. The UI formats it as `US$5,58` and the converter does not offer it.
- The display names and units come from `SERIES` in `lib/bcentral-client.ts`, not from the API's `descripEsp`. Some names have no accents (`Dolar observado`) and stay that way.

Changing a series code requires asking first (AGENTS.md).

## Quirks

The client handles all of these. Do not undo them.

- **ISO-8859-1 body.** The response is Latin-1, not UTF-8. `response.json()` would decode it as UTF-8 and corrupt accents, so the client reads `arrayBuffer()` and decodes it with `TextDecoder('iso-8859-1')`.
- **Errors with HTTP 200.** A failure comes back with status 200 and a non-zero `Codigo` in the body (for example `-50` with "Código de serie inválido para la consulta"). The message does not distinguish an invalid series from wrong credentials. The client checks `Codigo` on every response.
- **Errors must not be cached.** Because of the HTTP 200 above, the `fetch` Data Cache would store an error as a valid response. The `fetch` uses `cache: 'no-store'`, and the validated result is cached with `unstable_cache`, which never stores a thrown error.
- **Invalid bodies.** The API can answer with HTML (for example during maintenance). A body that is not JSON becomes a `BancoCentralApiError`.
- **Dates as `DD-MM-YYYY`.** `indexDateString` is not ISO. The client parses it and returns midnight UTC (`2026-11-01T00:00:00.000Z`): a calendar day, not an instant.
- **Values as strings.** `value` is a string such as `"946.24"`; the client converts it to a number.
- **`statusCode`.** Only observations with `statusCode === 'OK'` are kept. Days without data come as `ND` (with `value: "NaN"`) or are left out, depending on the series. `Obs` can be `null`, which gives an empty series.
- **Explicit `firstdate` and `lastdate`.** Without them the API returns the whole history of the series. The client always sends both:
  - The latest value (`getUltimoValor`) asks for the last 120 days and keeps the most recent `OK` point.
  - The history endpoint asks for 1 January to 31 December, or to today for the current year.
- **Padding past the last publication.** Past the last published date, the API may repeat the last value with status `OK`. The client does not try to detect this. `/api/uf/proximos` avoids it for the UF by never asking past the last day the 9th rule guarantees is published (`lib/uf-proximos.ts`).
