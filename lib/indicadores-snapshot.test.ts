import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCodigoSerieBancoCentral } from '@/lib/bcentral-client';
import { INDICADOR_CODIGOS, type IndicadorCodigo } from '@/types/indicador';

// Tests directos de obtenerSnapshot. Solo se mockea fetch (el borde hacia el
// Banco Central); el Map de fallback vive a nivel de modulo, asi que cada test
// importa una copia nueva con vi.resetModules().

const AHORA = new Date('2026-12-11T15:00:00.000Z');

function bufferLatin1(texto: string): ArrayBuffer {
  const bytes = new Uint8Array(texto.length);
  for (let i = 0; i < texto.length; i += 1) {
    bytes[i] = texto.charCodeAt(i) & 0xff;
  }
  return bytes.buffer;
}

function respuesta(json: unknown): Response {
  return { arrayBuffer: async () => bufferLatin1(JSON.stringify(json)) } as Response;
}

function respuestaOk(): Response {
  return respuesta({
    Codigo: 0,
    Descripcion: 'Success',
    Series: {
      descripEsp: 'Serie',
      descripIng: 'Series',
      seriesId: 'X',
      Obs: [{ indexDateString: '10-12-2026', value: '1', statusCode: 'OK' }],
    },
    SeriesInfos: [],
  });
}

function respuestaErrorBanco(): Response {
  return respuesta({
    Codigo: -50,
    Descripcion: 'fallo simulado',
    Series: { descripEsp: null, descripIng: null, seriesId: null, Obs: null },
    SeriesInfos: [],
  });
}

// Codigo 0 pero sin Series: el cliente falla con un TypeError, no con un
// BancoCentralApiError.
function respuestaSinSeries(): Response {
  return respuesta({ Codigo: 0, Descripcion: 'Success', Series: null, SeriesInfos: [] });
}

function falla(codigo: IndicadorCodigo, conRespuesta: () => Response) {
  const serie = getCodigoSerieBancoCentral(codigo);
  vi.mocked(fetch).mockImplementation(async (url) =>
    url instanceof URL && url.searchParams.get('timeseries') === serie
      ? conRespuesta()
      : respuestaOk(),
  );
}

async function obtenerSnapshot() {
  const modulo = await import('@/lib/indicadores-snapshot');
  return modulo.obtenerSnapshot();
}

describe('obtenerSnapshot', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(AHORA);
    vi.stubGlobal('fetch', vi.fn());
    vi.stubEnv('BCENTRAL_USER', 'usuario-test');
    vi.stubEnv('BCENTRAL_PASS', 'clave-test');
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('un error que no es BancoCentralApiError se registra con el log generico y no afecta a los demas', async () => {
    falla('ipc', respuestaSinSeries);

    const snapshot = await obtenerSnapshot();

    expect(snapshot).not.toBeNull();
    expect(snapshot?.ipc).toBeUndefined();
    INDICADOR_CODIGOS.filter((codigo) => codigo !== 'ipc').forEach((codigo) => {
      expect(snapshot?.[codigo]?.valor).toBe(1);
    });
    expect(console.error).toHaveBeenCalledTimes(1);
    expect(console.error).toHaveBeenCalledWith(
      'Error inesperado obteniendo ipc de Banco Central:',
      expect.any(TypeError),
    );
  });

  it('fecha es la hora en que se arma el snapshot, no la fecha del dato', async () => {
    vi.mocked(fetch).mockImplementation(async () => respuestaOk());

    const snapshot = await obtenerSnapshot();

    expect(snapshot?.fecha).toBe(AHORA.toISOString());
    expect(snapshot?.uf?.fecha).toBe('2026-12-10T00:00:00.000Z');
  });

  it('un indicador que nunca tuvo valor se omite: sin null ni undefined en el JSON', async () => {
    falla('tpm', respuestaErrorBanco);

    const snapshot = await obtenerSnapshot();

    expect(snapshot).not.toBeNull();
    expect(Object.keys(snapshot ?? {})).not.toContain('tpm');
    const json = JSON.parse(JSON.stringify(snapshot)) as Record<string, unknown>;
    expect(json).not.toHaveProperty('tpm');
    expect(Object.values(json).every((valor) => valor !== null && valor !== undefined)).toBe(true);
    expect(Object.keys(json)).toHaveLength(3 + INDICADOR_CODIGOS.length - 1);
  });
});
