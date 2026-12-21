import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/uf/proximos/route';

// El Banco Central responde en ISO-8859-1 (ver lib/bcentral-client.ts).
function bufferLatin1(texto: string): ArrayBuffer {
  const bytes = new Uint8Array(texto.length);
  for (let i = 0; i < texto.length; i += 1) {
    bytes[i] = texto.charCodeAt(i) & 0xff;
  }
  return bytes.buffer;
}

function respuestaBanco(cuerpo: unknown): Response {
  return { arrayBuffer: async () => bufferLatin1(JSON.stringify(cuerpo)) } as Response;
}

function respuestaUf(obs: { indexDateString: string; value: string; statusCode: string }[]) {
  return respuestaBanco({
    Codigo: 0,
    Descripcion: 'Success',
    Series: {
      descripEsp: 'Unidad de fomento (UF)',
      descripIng: 'Unit of account (UF)',
      seriesId: 'F073.UFF.PRE.Z.D',
      Obs: obs,
    },
    SeriesInfos: [],
  });
}

function respuestaError(): Response {
  return respuestaBanco({
    Codigo: -50,
    Descripcion: 'An internal error has occurred, information is not available.',
    Series: { descripEsp: null, descripIng: null, seriesId: null, Obs: null },
    SeriesInfos: [],
  });
}

describe('GET /api/uf/proximos', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.stubGlobal('fetch', vi.fn());
    vi.stubEnv('BCENTRAL_USER', 'usuario-test');
    vi.stubEnv('BCENTRAL_PASS', 'clave-test');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('pide al Banco Central desde manana hasta el 9 del mes siguiente (dia 10 o despues)', async () => {
    vi.setSystemTime(new Date('2027-03-15T15:00:00Z'));
    vi.mocked(fetch).mockResolvedValueOnce(respuestaUf([]));

    await GET();

    const url = vi.mocked(fetch).mock.calls[0][0] as URL;
    expect(url.searchParams.get('timeseries')).toBe('F073.UFF.PRE.Z.D');
    expect(url.searchParams.get('firstdate')).toBe('2027-03-16');
    expect(url.searchParams.get('lastdate')).toBe('2027-04-09');
  });

  it('pide solo hasta el 9 del mes en curso entre el dia 1 y el 8', async () => {
    vi.setSystemTime(new Date('2027-03-03T15:00:00Z'));
    vi.mocked(fetch).mockResolvedValueOnce(respuestaUf([]));

    await GET();

    const url = vi.mocked(fetch).mock.calls[0][0] as URL;
    expect(url.searchParams.get('firstdate')).toBe('2027-03-04');
    expect(url.searchParams.get('lastdate')).toBe('2027-03-09');
  });

  it('responde 200 con { serie } ordenada, sin dias fuera del rango ni observaciones no OK', async () => {
    vi.setSystemTime(new Date('2027-03-07T15:00:00Z'));
    vi.mocked(fetch).mockResolvedValueOnce(
      respuestaUf([
        { indexDateString: '09-03-2027', value: '41700.10', statusCode: 'OK' },
        { indexDateString: '07-03-2027', value: '41690.00', statusCode: 'OK' },
        { indexDateString: '08-03-2027', value: '41695.05', statusCode: 'OK' },
        { indexDateString: '10-03-2027', value: '41700.10', statusCode: 'OK' },
        { indexDateString: '08-03-2027', value: 'NaN', statusCode: 'ND' },
      ]),
    );

    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toMatch(/^application\/json/);
    expect(response.headers.get('cache-control')).toBe(
      'public, s-maxage=3600, stale-while-revalidate=3600',
    );
    expect(await response.json()).toEqual({
      serie: [
        { fecha: '2027-03-08T00:00:00.000Z', valor: 41695.05 },
        { fecha: '2027-03-09T00:00:00.000Z', valor: 41700.1 },
      ],
    });
  });

  it('el dia 9 responde una serie vacia sin llamar al Banco Central', async () => {
    vi.setSystemTime(new Date('2027-03-09T15:00:00Z'));

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ serie: [] });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('responde 502 generico con no-store si el Banco Central falla, sin credenciales en el log', async () => {
    vi.setSystemTime(new Date('2027-03-15T15:00:00Z'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(fetch).mockResolvedValueOnce(respuestaError());

    const response = await GET();

    expect(response.status).toBe(502);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      error: 'No se pudo obtener la UF desde el Banco Central',
    });
    const log = vi.mocked(console.error).mock.calls[0].map(String).join(' ');
    expect(log).toContain('-50');
    expect(log).not.toContain('usuario-test');
    expect(log).not.toContain('clave-test');
  });

  it('responde 502 si faltan las credenciales', async () => {
    vi.setSystemTime(new Date('2027-03-15T15:00:00Z'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.unstubAllEnvs();
    vi.stubEnv('BCENTRAL_USER', '');
    vi.stubEnv('BCENTRAL_PASS', '');

    const response = await GET();

    expect(response.status).toBe(502);
    expect(fetch).not.toHaveBeenCalled();
  });
});
