import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BancoCentralApiError,
  TTL_ANIO_CERRADO,
  TTL_SERIE_DIARIA,
  TTL_SERIE_MENSUAL,
  fechaISO,
  getSerieHistorica,
  getTtlSerieHistorica,
  getUltimoValor,
} from '@/lib/bcentral-client';
import { anioEnChile } from '@/lib/fecha-chile';

// La API declara charset=ISO-8859-1 en el Content-Type. Estos helpers simulan
// exactamente eso: codifican un string como bytes Latin-1 (no UTF-8) para que
// el mock de fetch se comporte igual que el servidor real.
function bufferLatin1(texto: string): ArrayBuffer {
  const bytes = new Uint8Array(texto.length);
  for (let i = 0; i < texto.length; i += 1) {
    bytes[i] = texto.charCodeAt(i) & 0xff;
  }
  return bytes.buffer;
}

function mockRespuesta(json: unknown) {
  return {
    arrayBuffer: async () => bufferLatin1(JSON.stringify(json)),
  } as Response;
}

describe('bcentral-client', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
    vi.stubEnv('BCENTRAL_USER', 'usuario-test');
    vi.stubEnv('BCENTRAL_PASS', 'clave-test');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('decodifica correctamente campos con tildes/ene (regresion Latin-1 vs UTF-8)', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      mockRespuesta({
        Codigo: -50,
        Descripcion: 'Código de serie inválido para la consulta',
        Series: { descripEsp: null, descripIng: null, seriesId: null, Obs: null },
        SeriesInfos: [],
      }),
    );

    await expect(getSerieHistorica('uf', '2026-07-01', '2026-07-27')).rejects.toThrow(
      /Código de serie inválido para la consulta/,
    );
  });

  it('descarta observaciones con statusCode distinto de "OK"', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      mockRespuesta({
        Codigo: 0,
        Descripcion: 'Success',
        Series: {
          descripEsp: 'Dolar observado',
          descripIng: 'Observed dollar',
          seriesId: 'F073.TCO.PRE.Z.D',
          Obs: [
            { indexDateString: '24-07-2026', value: '946.24', statusCode: 'OK' },
            { indexDateString: '25-07-2026', value: 'NaN', statusCode: 'ND' },
            { indexDateString: '26-07-2026', value: 'NaN', statusCode: 'ND' },
            { indexDateString: '27-07-2026', value: '946.14', statusCode: 'OK' },
          ],
        },
        SeriesInfos: [],
      }),
    );

    const serie = await getSerieHistorica('dolar', '2026-07-24', '2026-07-27');

    expect(serie.serie).toEqual([
      { fecha: '2026-07-24T00:00:00.000Z', valor: 946.24 },
      { fecha: '2026-07-27T00:00:00.000Z', valor: 946.14 },
    ]);
  });

  it('detecta y propaga un error con Codigo distinto de 0 aunque el HTTP sea 200', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      mockRespuesta({
        Codigo: -50,
        Descripcion: 'An internal error has occurred, information is not available.',
        Series: { descripEsp: null, descripIng: null, seriesId: null, Obs: null },
        SeriesInfos: [],
      }),
    );

    await expect(getSerieHistorica('uf', '2026-07-01', '2026-07-27')).rejects.toBeInstanceOf(
      BancoCentralApiError,
    );
  });

  it('documenta el comportamiento actual ante una cola de valores repetidos (relleno stale)', async () => {
    // La UF se recalcula por interpolacion diaria: no deberia quedar plana
    // por varios dias seguidos. El Banco Central igual repite el ultimo
    // valor conocido con statusCode "OK" para fechas mas alla de lo
    // realmente publicado (ver docs/banco-central.md). Este
    // cliente NO intenta detectar ni corregir esa corrida: devuelve
    // literalmente el ultimo punto cronologico, tal como llega.
    vi.mocked(fetch).mockResolvedValueOnce(
      mockRespuesta({
        Codigo: 0,
        Descripcion: 'Success',
        Series: {
          descripEsp: 'Unidad de fomento (UF)',
          descripIng: 'Unit of account (UF)',
          seriesId: 'F073.UFF.PRE.Z.D',
          Obs: [
            { indexDateString: '08-07-2026', value: '40842.07', statusCode: 'OK' },
            { indexDateString: '09-07-2026', value: '40844.79', statusCode: 'OK' },
            { indexDateString: '10-07-2026', value: '40844.79', statusCode: 'OK' },
            { indexDateString: '11-07-2026', value: '40844.79', statusCode: 'OK' },
          ],
        },
        SeriesInfos: [],
      }),
    );

    const indicador = await getUltimoValor('uf');

    expect(indicador.fecha).toBe('2026-07-11T00:00:00.000Z');
    expect(indicador.valor).toBe(40844.79);
  });

  it('parsea indexDateString DD-MM-YYYY y value string a number, con y sin decimales', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      mockRespuesta({
        Codigo: 0,
        Descripcion: 'Success',
        Series: {
          descripEsp: 'Dolar observado',
          descripIng: 'Observed dollar',
          seriesId: 'F073.TCO.PRE.Z.D',
          Obs: [
            { indexDateString: '21-07-2026', value: '933', statusCode: 'OK' },
            { indexDateString: '22-07-2026', value: '932.84', statusCode: 'OK' },
          ],
        },
        SeriesInfos: [],
      }),
    );

    const serie = await getSerieHistorica('dolar', '2026-07-21', '2026-07-22');

    expect(serie.serie).toEqual([
      { fecha: '2026-07-21T00:00:00.000Z', valor: 933 },
      { fecha: '2026-07-22T00:00:00.000Z', valor: 932.84 },
    ]);
  });

  it('siempre pasa firstdate y lastdate explicitos a GetSeries', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      mockRespuesta({
        Codigo: 0,
        Descripcion: 'Success',
        Series: { descripEsp: 'UF', descripIng: 'UF', seriesId: 'F073.UFF.PRE.Z.D', Obs: [] },
        SeriesInfos: [],
      }),
    );

    await getSerieHistorica('uf', '2026-01-01', '2026-01-31');

    const url = vi.mocked(fetch).mock.calls[0][0] as URL;
    expect(url.searchParams.get('firstdate')).toBe('2026-01-01');
    expect(url.searchParams.get('lastdate')).toBe('2026-01-31');
    expect(url.searchParams.get('function')).toBe('GetSeries');
  });

  it('usa una unidad_medida fija por indicador, no derivada de descripEsp', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      mockRespuesta({
        Codigo: 0,
        Descripcion: 'Success',
        Series: {
          // descripEsp con una unidad distinta a proposito ("oz" en vez de
          // "libra"), tal como se documento en el hallazgo real con
          // libra_cobre: no debe influir en unidad_medida.
          descripEsp: 'Precios de productos basicos / Onza troy de Cobre. Dolares / oz',
          descripIng: 'Basic commodity prices / Copper troy ounce. Dollars / oz',
          seriesId: 'F019.PPB.PRE.100.D',
          Obs: [{ indexDateString: '27-07-2026', value: '6.1685', statusCode: 'OK' }],
        },
        SeriesInfos: [],
      }),
    );

    const serie = await getSerieHistorica('libra_cobre', '2026-07-27', '2026-07-27');

    expect(serie.unidad_medida).toBe('Dolar');
  });

  describe('fallos de transporte', () => {
    it('corta la peticion a los 8 s y lanza BancoCentralApiError "Tiempo de espera agotado"', async () => {
      vi.useFakeTimers();
      // fetch que nunca responde por si solo: solo termina cuando se aborta la
      // senal. En Node, fetch rechaza con un DOMException "AbortError" que es
      // instanceof Error; el DOMException de jsdom (entorno de estos tests) no
      // lo es, asi que se simula con un Error con el mismo name.
      vi.mocked(fetch).mockImplementation(
        (_url, init) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () =>
              reject(
                Object.assign(new Error('This operation was aborted'), { name: 'AbortError' }),
              ),
            );
          }),
      );

      let resultado: unknown = 'pendiente';
      void getSerieHistorica('dolar', '2026-07-01', '2026-07-27').catch((error: unknown) => {
        resultado = error;
      });

      await vi.advanceTimersByTimeAsync(7999);
      expect(resultado).toBe('pendiente');

      // Sin esperar la promesa: si el timeout no se dispara, el test falla al
      // instante en vez de quedarse colgado.
      await vi.advanceTimersByTimeAsync(1);

      expect(resultado).toBeInstanceOf(BancoCentralApiError);
      expect((resultado as BancoCentralApiError).message).toMatch(/Tiempo de espera agotado/);
      expect((resultado as BancoCentralApiError).codigoSerie).toBe('F073.TCO.PRE.Z.D');
    });

    it('convierte un rechazo de fetch (error de red) en BancoCentralApiError', async () => {
      vi.mocked(fetch).mockRejectedValueOnce(new TypeError('fetch failed'));

      const promesa = getSerieHistorica('dolar', '2026-07-01', '2026-07-27');

      await expect(promesa).rejects.toBeInstanceOf(BancoCentralApiError);
      await expect(promesa).rejects.toThrow(/Error de red/);
    });
  });

  it('devuelve una serie vacia cuando Series.Obs es null', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      mockRespuesta({
        Codigo: 0,
        Descripcion: 'Success',
        Series: {
          descripEsp: 'IPC',
          descripIng: 'CPI',
          seriesId: 'F074.IPC.VAR.Z.Z.C.M',
          Obs: null,
        },
        SeriesInfos: [],
      }),
    );

    const serie = await getSerieHistorica('ipc', '2026-01-01', '2026-01-31');

    expect(serie.serie).toEqual([]);
  });

  describe('getUltimoValor', () => {
    it('lanza BancoCentralApiError cuando no hay ninguna observacion "OK" en la ventana', async () => {
      vi.mocked(fetch).mockResolvedValueOnce(
        mockRespuesta({
          Codigo: 0,
          Descripcion: 'Success',
          Series: {
            descripEsp: 'Dolar observado',
            descripIng: 'Observed dollar',
            seriesId: 'F073.TCO.PRE.Z.D',
            Obs: [
              { indexDateString: '25-07-2026', value: 'NaN', statusCode: 'ND' },
              { indexDateString: '26-07-2026', value: 'NaN', statusCode: 'ND' },
            ],
          },
          SeriesInfos: [],
        }),
      );

      const promesa = getUltimoValor('dolar');

      await expect(promesa).rejects.toBeInstanceOf(BancoCentralApiError);
      await expect(promesa).rejects.toThrow(/Sin observaciones "OK"/);
    });

    it('toma la observacion mas reciente por fecha aunque lleguen desordenadas', async () => {
      vi.mocked(fetch).mockResolvedValueOnce(
        mockRespuesta({
          Codigo: 0,
          Descripcion: 'Success',
          Series: {
            descripEsp: 'Dolar observado',
            descripIng: 'Observed dollar',
            seriesId: 'F073.TCO.PRE.Z.D',
            Obs: [
              { indexDateString: '24-07-2026', value: '946.24', statusCode: 'OK' },
              { indexDateString: '28-07-2026', value: '951.10', statusCode: 'OK' },
              { indexDateString: '27-07-2026', value: '946.14', statusCode: 'OK' },
            ],
          },
          SeriesInfos: [],
        }),
      );

      const indicador = await getUltimoValor('dolar');

      expect(indicador.fecha).toBe('2026-07-28T00:00:00.000Z');
      expect(indicador.valor).toBe(951.1);
    });

    it('por defecto pide los ultimos 120 dias, con lastdate = hoy', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-11T15:00:00.000Z'));
      vi.mocked(fetch).mockResolvedValueOnce(
        mockRespuesta({
          Codigo: 0,
          Descripcion: 'Success',
          Series: {
            descripEsp: 'Dolar observado',
            descripIng: 'Observed dollar',
            seriesId: 'F073.TCO.PRE.Z.D',
            Obs: [{ indexDateString: '11-12-2026', value: '950', statusCode: 'OK' }],
          },
          SeriesInfos: [],
        }),
      );

      await getUltimoValor('dolar');

      const url = vi.mocked(fetch).mock.calls[0][0] as URL;
      expect(url.searchParams.get('firstdate')).toBe('2026-08-13');
      expect(url.searchParams.get('lastdate')).toBe('2026-12-11');
    });

    it('a las 22:30 de Chile corta en hoy de Chile, no en manana UTC (DBO-1415)', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      // 22:30 del 11 de diciembre en Santiago = 01:30 del 12 en UTC.
      vi.setSystemTime(new Date('2026-12-12T01:30:00.000Z'));
      vi.mocked(fetch).mockResolvedValueOnce(
        mockRespuesta({
          Codigo: 0,
          Descripcion: 'Success',
          Series: {
            descripEsp: 'Unidad de fomento (UF)',
            descripIng: 'Unit of account (UF)',
            seriesId: 'F073.UFF.PRE.Z.D',
            Obs: [{ indexDateString: '11-12-2026', value: '40000', statusCode: 'OK' }],
          },
          SeriesInfos: [],
        }),
      );

      const indicador = await getUltimoValor('uf');

      const url = vi.mocked(fetch).mock.calls[0][0] as URL;
      expect(url.searchParams.get('firstdate')).toBe('2026-08-13');
      expect(url.searchParams.get('lastdate')).toBe('2026-12-11');
      expect(indicador.fecha).toBe('2026-12-11T00:00:00.000Z');
    });
  });

  it('convierte un body que no es JSON (HTML, truncado) en BancoCentralApiError', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      arrayBuffer: async () => bufferLatin1('<html><body>Servicio en mantencion</body></html>'),
    } as Response);

    const promesa = getSerieHistorica('dolar', '2026-07-01', '2026-07-27');

    await expect(promesa).rejects.toBeInstanceOf(BancoCentralApiError);
    await expect(promesa).rejects.toMatchObject({ codigoSerie: 'F073.TCO.PRE.Z.D' });
  });

  it('lanza BancoCentralApiError si faltan las credenciales de entorno', async () => {
    vi.unstubAllEnvs();

    await expect(getSerieHistorica('uf', '2026-07-01', '2026-07-27')).rejects.toBeInstanceOf(
      BancoCentralApiError,
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  // vitest-setup.ts instala por defecto una cache que no guarda nada. Aqui se
  // instala una en memoria con la misma interfaz que usa unstable_cache, para
  // comprobar que guarda lo valido con su TTL y nunca un error.
  describe('cache de las series', () => {
    interface EntradaCache {
      kind: string;
      data: { body: string };
      revalidate: number;
    }

    let guardadas: Map<string, EntradaCache>;

    function respuestaOk(seriesId: string) {
      return mockRespuesta({
        Codigo: 0,
        Descripcion: 'Success',
        Series: {
          descripEsp: 'Serie',
          descripIng: 'Series',
          seriesId,
          Obs: [{ indexDateString: '01-07-2020', value: '100', statusCode: 'OK' }],
        },
        SeriesInfos: [],
      });
    }

    beforeEach(() => {
      guardadas = new Map();
      (globalThis as { __incrementalCache?: unknown }).__incrementalCache = {
        generateSimpleCacheKey: async (clave: string) => clave,
        get: async (clave: string) => {
          const entrada = guardadas.get(clave);
          return entrada ? { value: entrada, isStale: false } : null;
        },
        set: async (clave: string, entrada: EntradaCache) => {
          guardadas.set(clave, entrada);
        },
      };
    });

    it('la clave es corta y no lleva el codigo de la consulta, para que el log de un fallo en segundo plano sea legible (DBO-1392)', async () => {
      vi.mocked(fetch).mockResolvedValue(respuestaOk('F073.UFF.PRE.Z.D'));

      await getSerieHistorica('uf', '2020-01-01', '2020-12-31');

      const [clave] = [...guardadas.keys()];
      expect(clave.length).toBeLessThan(300);
      expect(clave).toContain('bcentral-serie-historica,v1');
      expect(clave).toContain('["uf","2020-01-01","2020-12-31"]');
      expect(clave).not.toContain('llamarGetSeries');
      expect(clave.startsWith('function () { [native code] }-')).toBe(true);
      expect(clave).not.toContain('si3.bcentral.cl');
      expect(clave).not.toContain('BCENTRAL_');
    });

    it('una serie valida se guarda: la segunda llamada no consulta al Banco Central', async () => {
      vi.mocked(fetch).mockResolvedValue(respuestaOk('F073.UFF.PRE.Z.D'));

      const primera = await getSerieHistorica('uf', '2020-01-01', '2020-12-31');
      const segunda = await getSerieHistorica('uf', '2020-01-01', '2020-12-31');

      expect(segunda).toEqual(primera);
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('la clave incluye el indicador y el rango: otra consulta vuelve a llamar', async () => {
      vi.mocked(fetch).mockResolvedValue(respuestaOk('F073.UFF.PRE.Z.D'));

      await getSerieHistorica('uf', '2020-01-01', '2020-12-31');
      await getSerieHistorica('uf', '2021-01-01', '2021-12-31');
      await getSerieHistorica('dolar', '2020-01-01', '2020-12-31');

      expect(fetch).toHaveBeenCalledTimes(3);
    });

    it.each([
      [
        'Codigo distinto de 0 con HTTP 200',
        () =>
          mockRespuesta({
            Codigo: -1,
            Descripcion: 'Error temporal',
            Series: { descripEsp: null, descripIng: null, seriesId: null, Obs: null },
            SeriesInfos: [],
          }),
      ],
      [
        'HTTP de error con body HTML',
        () =>
          ({
            ok: false,
            status: 503,
            arrayBuffer: async () => bufferLatin1('<html>Service Unavailable</html>'),
          }) as Response,
      ],
    ])(
      'un error (%s) no se guarda: la siguiente llamada vuelve a consultar',
      async (_caso, error) => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.mocked(fetch)
          .mockResolvedValueOnce(error())
          .mockResolvedValueOnce(respuestaOk('F073.UFF.PRE.Z.D'));

        await expect(getSerieHistorica('uf', '2020-01-01', '2020-12-31')).rejects.toBeInstanceOf(
          BancoCentralApiError,
        );
        const serie = await getSerieHistorica('uf', '2020-01-01', '2020-12-31');

        expect(serie.serie).toHaveLength(1);
        expect(fetch).toHaveBeenCalledTimes(2);
        expect(guardadas.size).toBe(1);
        vi.mocked(console.error).mockRestore();
      },
    );

    it('un timeout no se guarda: la siguiente llamada vuelve a consultar', async () => {
      vi.useFakeTimers();
      vi.mocked(fetch)
        .mockImplementationOnce(
          (_url, init) =>
            new Promise((_resolve, reject) => {
              init?.signal?.addEventListener('abort', () =>
                reject(Object.assign(new Error('aborted'), { name: 'AbortError' })),
              );
            }),
        )
        .mockResolvedValueOnce(respuestaOk('F073.UFF.PRE.Z.D'));

      const primera = getSerieHistorica('uf', '2020-01-01', '2020-12-31');
      const rechazo = expect(primera).rejects.toThrow('Tiempo de espera agotado');
      await vi.advanceTimersByTimeAsync(8000);
      await rechazo;
      vi.useRealTimers();

      await getSerieHistorica('uf', '2020-01-01', '2020-12-31');

      expect(fetch).toHaveBeenCalledTimes(2);
      expect(guardadas.size).toBe(1);
    });

    it('el fetch al Banco Central no usa el Data Cache de Next', async () => {
      vi.mocked(fetch).mockResolvedValue(respuestaOk('F073.UFF.PRE.Z.D'));

      await getSerieHistorica('uf', '2020-01-01', '2020-12-31');

      expect(vi.mocked(fetch).mock.calls[0][1]).toMatchObject({ cache: 'no-store' });
    });

    it.each([
      ['una serie diaria del anio en curso', 'dolar', 'F073.TCO.PRE.Z.D', false, TTL_SERIE_DIARIA],
      [
        'una serie mensual del anio en curso',
        'ipc',
        'F074.IPC.VAR.Z.Z.C.M',
        false,
        TTL_SERIE_MENSUAL,
      ],
      [
        'un anio cerrado, aunque la serie sea diaria',
        'dolar',
        'F073.TCO.PRE.Z.D',
        true,
        TTL_ANIO_CERRADO,
      ],
    ] as const)('%s se guarda con su TTL', async (_caso, codigo, seriesId, cerrado, ttl) => {
      vi.mocked(fetch).mockResolvedValue(respuestaOk(seriesId));
      const anio = anioEnChile() - (cerrado ? 1 : 0);

      await getSerieHistorica(codigo, `${anio}-01-01`, `${anio}-12-31`);

      expect([...guardadas.values()].map((entrada) => entrada.revalidate)).toEqual([ttl]);
    });

    it('el 31 de diciembre a las 23:00 de Chile el anio que termina aun no esta cerrado', () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2027-01-01T02:00:00.000Z'));

      expect(getTtlSerieHistorica('dolar', '2026-12-31')).toBe(TTL_SERIE_DIARIA);
    });

    it('los TTL siguen la decision D4: 1 h, 6 h y 7 dias', () => {
      expect(TTL_SERIE_DIARIA).toBe(3600);
      expect(TTL_SERIE_MENSUAL).toBe(21600);
      expect(TTL_ANIO_CERRADO).toBe(604800);
    });
  });

  it('fechaISO da YYYY-MM-DD en UTC, aunque en Chile aun sea el dia anterior', () => {
    // 02:00 UTC del 1 de enero son las 23:00 del 31 de diciembre en Chile.
    expect(fechaISO(new Date('2026-01-01T02:00:00.000Z'))).toBe('2026-01-01');
  });
});
