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

  it('entre el dia 1 y el 8 pide tambien la tabla nueva, hasta el 9 del mes siguiente', async () => {
    vi.setSystemTime(new Date('2027-03-03T15:00:00Z'));
    vi.mocked(fetch).mockResolvedValueOnce(respuestaUf([]));

    await GET();

    const url = vi.mocked(fetch).mock.calls[0][0] as URL;
    expect(url.searchParams.get('firstdate')).toBe('2027-03-04');
    expect(url.searchParams.get('lastdate')).toBe('2027-04-09');
  });

  it('responde 200 con { serie } ordenada, sin dias pasados ni observaciones no OK', async () => {
    vi.setSystemTime(new Date('2027-03-15T15:00:00Z'));
    vi.mocked(fetch).mockResolvedValueOnce(
      respuestaUf([
        { indexDateString: '17-03-2027', value: '41705.20', statusCode: 'OK' },
        { indexDateString: '15-03-2027', value: '41700.10', statusCode: 'OK' },
        { indexDateString: '16-03-2027', value: '41702.65', statusCode: 'OK' },
        { indexDateString: '17-03-2027', value: 'NaN', statusCode: 'ND' },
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
        { fecha: '2027-03-16T00:00:00.000Z', valor: 41702.65 },
        { fecha: '2027-03-17T00:00:00.000Z', valor: 41705.2 },
      ],
    });
  });

  describe('del 1 al 9: la tabla nueva solo se entrega si el Banco Central la publico', () => {
    const tablaVigente = [
      { indexDateString: '08-03-2027', value: '41695.05', statusCode: 'OK' },
      { indexDateString: '09-03-2027', value: '41700.10', statusCode: 'OK' },
    ];

    it('el dia 9 con la tabla nueva publicada devuelve del 10 al 9 del mes siguiente', async () => {
      vi.setSystemTime(new Date('2027-03-09T15:00:00Z'));
      vi.mocked(fetch).mockResolvedValueOnce(
        respuestaUf([
          ...tablaVigente,
          { indexDateString: '10-03-2027', value: '41702.00', statusCode: 'OK' },
          { indexDateString: '11-03-2027', value: '41703.90', statusCode: 'OK' },
          { indexDateString: '09-04-2027', value: '41760.00', statusCode: 'OK' },
        ]),
      );

      const body = (await (await GET()).json()) as { serie: { fecha: string }[] };

      expect(body.serie.map((p) => p.fecha)).toEqual([
        '2027-03-10T00:00:00.000Z',
        '2027-03-11T00:00:00.000Z',
        '2027-04-09T00:00:00.000Z',
      ]);
      const url = vi.mocked(fetch).mock.calls[0][0] as URL;
      expect(url.searchParams.get('firstdate')).toBe('2027-03-09');
    });

    it('el dia 9 sin la tabla nueva devuelve una serie vacia', async () => {
      vi.setSystemTime(new Date('2027-03-09T15:00:00Z'));
      vi.mocked(fetch).mockResolvedValueOnce(respuestaUf(tablaVigente));

      expect(await (await GET()).json()).toEqual({ serie: [] });
    });

    it('descarta el relleno: un dia 10 igual al 9 no cuenta como tabla nueva', async () => {
      vi.setSystemTime(new Date('2027-03-07T15:00:00Z'));
      vi.mocked(fetch).mockResolvedValueOnce(
        respuestaUf([
          ...tablaVigente,
          { indexDateString: '10-03-2027', value: '41700.10', statusCode: 'OK' },
          { indexDateString: '11-03-2027', value: '41700.10', statusCode: 'OK' },
        ]),
      );

      const body = (await (await GET()).json()) as { serie: { fecha: string }[] };

      expect(body.serie.map((p) => p.fecha)).toEqual([
        '2027-03-08T00:00:00.000Z',
        '2027-03-09T00:00:00.000Z',
      ]);
    });

    it('el dia 8 con la tabla nueva ya publicada la entrega', async () => {
      vi.setSystemTime(new Date('2027-03-08T15:00:00Z'));
      vi.mocked(fetch).mockResolvedValueOnce(
        respuestaUf([
          ...tablaVigente,
          { indexDateString: '10-03-2027', value: '41702.00', statusCode: 'OK' },
        ]),
      );

      const body = (await (await GET()).json()) as { serie: { fecha: string }[] };

      expect(body.serie.map((p) => p.fecha)).toEqual([
        '2027-03-09T00:00:00.000Z',
        '2027-03-10T00:00:00.000Z',
      ]);
    });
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
