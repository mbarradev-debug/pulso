import type { IndicadorCodigo } from '@/types/indicador';

// Fixtures for the API contract tests (*.contract.test.ts). They imitate the
// raw Banco Central GetSeries responses: ISO-8859-1 bytes, HTTP 200 even on
// error, DD-MM-YYYY dates and string values. The contract suites only mock
// the global fetch with these, never internal modules.
//
// Like the contract suites, change these only with explicit approval.

function bytesLatin1(texto: string): ArrayBuffer {
  const bytes = new Uint8Array(texto.length);
  for (let i = 0; i < texto.length; i += 1) {
    const codigo = texto.charCodeAt(i);
    if (codigo > 0xff) {
      throw new Error(`Character outside ISO-8859-1 in fixture: ${texto[i]}`);
    }
    bytes[i] = codigo;
  }
  return bytes.buffer;
}

function respuesta(json: unknown): Response {
  const body = bytesLatin1(JSON.stringify(json));
  return new Response(body, {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=ISO-8859-1' },
  });
}

// Daily series (codes ending in .D): two published days plus one "ND" day.
export function respuestaSerieDiaria(): Response {
  return respuesta({
    Codigo: 0,
    Descripcion: 'Success',
    Series: {
      descripEsp: 'Dólar observado',
      descripIng: 'Observed dollar',
      seriesId: 'F073.TCO.PRE.Z.D',
      Obs: [
        { indexDateString: '01-12-2026', value: '951.32', statusCode: 'OK' },
        { indexDateString: '02-12-2026', value: '948.1', statusCode: 'OK' },
        { indexDateString: '03-12-2026', value: 'NaN', statusCode: 'ND' },
      ],
    },
    SeriesInfos: [],
  });
}

// Monthly series (codes ending in .M): one observation per month.
export function respuestaSerieMensual(): Response {
  return respuesta({
    Codigo: 0,
    Descripcion: 'Success',
    Series: {
      descripEsp: 'Índice de Precios al Consumidor, variación mensual',
      descripIng: 'Consumer Price Index, monthly change',
      seriesId: 'F074.IPC.VAR.Z.Z.C.M',
      Obs: [
        { indexDateString: '01-10-2026', value: '0.4', statusCode: 'OK' },
        { indexDateString: '01-11-2026', value: '-0.1', statusCode: 'OK' },
      ],
    },
    SeriesInfos: [],
  });
}

// Banco Central error: HTTP 200 with a non-zero Codigo in the body.
export function respuestaErrorBanco(): Response {
  return respuesta({
    Codigo: -50,
    Descripcion: 'Código de serie inválido o información no disponible',
    Series: { descripEsp: null, descripIng: null, seriesId: null, Obs: null },
    SeriesInfos: [],
  });
}

// Picks the daily or monthly fixture from the series code in the request URL.
export function respuestaSegunSerie(input: RequestInfo | URL): Response {
  const url = new URL(input instanceof Request ? input.url : input);
  const serie = url.searchParams.get('timeseries') ?? '';
  return serie.endsWith('.M') ? respuestaSerieMensual() : respuestaSerieDiaria();
}

// The `nombre` and `unidad_medida` of each code are part of the contract.
// They keep their original spelling without accents (decision D8).
export const NOMBRES_Y_UNIDADES = {
  uf: { nombre: 'Unidad de fomento (UF)', unidad_medida: 'Pesos' },
  ivp: { nombre: 'Indice de valor promedio (IVP)', unidad_medida: 'Pesos' },
  dolar: { nombre: 'Dolar observado', unidad_medida: 'Pesos' },
  euro: { nombre: 'Euro', unidad_medida: 'Pesos' },
  ipc: { nombre: 'Indice de Precios al Consumidor (IPC)', unidad_medida: 'Porcentaje' },
  utm: { nombre: 'Unidad Tributaria Mensual (UTM)', unidad_medida: 'Pesos' },
  imacec: { nombre: 'Imacec', unidad_medida: 'Porcentaje' },
  tpm: { nombre: 'Tasa de Politica Monetaria (TPM)', unidad_medida: 'Porcentaje' },
  libra_cobre: { nombre: 'Libra de cobre', unidad_medida: 'Dolar' },
  tasa_desempleo: { nombre: 'Tasa de desempleo', unidad_medida: 'Porcentaje' },
} as const satisfies Record<IndicadorCodigo, { nombre: string; unidad_medida: string }>;

const ISO_8601 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export function esFechaISO(valor: unknown): boolean {
  return typeof valor === 'string' && ISO_8601.test(valor) && !Number.isNaN(Date.parse(valor));
}
