import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/indicadores/[codigo]/[anio]/route';
import { anioEnChile } from '@/lib/fecha-chile';

// La API de Banco Central declara charset=ISO-8859-1: response.arrayBuffer()
// tiene que decodificar los bytes crudos como Latin-1 (ver bcentral-client.ts
// y su test). Estos mocks de fetch simulan exactamente ese formato de bytes.
function bufferLatin1(texto: string): ArrayBuffer {
  const bytes = new Uint8Array(texto.length);
  for (let i = 0; i < texto.length; i += 1) {
    bytes[i] = texto.charCodeAt(i) & 0xff;
  }
  return bytes.buffer;
}

function respuestaOk(): Response {
  return {
    arrayBuffer: async () =>
      bufferLatin1(
        JSON.stringify({
          Codigo: 0,
          Descripcion: 'Success',
          Series: {
            descripEsp: 'Unidad de fomento (UF)',
            descripIng: 'Unit of account (UF)',
            seriesId: 'F073.UFF.PRE.Z.D',
            Obs: [{ indexDateString: '02-01-2020', value: '39731.79', statusCode: 'OK' }],
          },
          SeriesInfos: [],
        }),
      ),
  } as Response;
}

function respuestaError(): Response {
  return {
    arrayBuffer: async () =>
      bufferLatin1(
        JSON.stringify({
          Codigo: -50,
          Descripcion: 'An internal error has occurred, information is not available.',
          Series: { descripEsp: null, descripIng: null, seriesId: null, Obs: null },
          SeriesInfos: [],
        }),
      ),
  } as Response;
}

function callRoute(codigo: string, anio: string) {
  const request = new NextRequest(`http://localhost:3000/api/indicadores/${codigo}/${anio}`);
  return GET(request, { params: Promise.resolve({ codigo, anio }) });
}

describe('GET /api/indicadores/[codigo]/[anio]', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
    vi.stubEnv('BCENTRAL_USER', 'usuario-test');
    vi.stubEnv('BCENTRAL_PASS', 'clave-test');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('responde 200 con la serie historica para un codigo y anio validos', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(respuestaOk());

    const response = await callRoute('uf', '2020');

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.codigo).toBe('uf');
    expect(body.serie).toEqual([{ fecha: '2020-01-02T00:00:00.000Z', valor: 39731.79 }]);
  });

  it('construye firstdate/lastdate explicitos: 1 de enero a 31 de diciembre para un anio pasado', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(respuestaOk());

    await callRoute('uf', '2020');

    const url = vi.mocked(fetch).mock.calls[0][0] as URL;
    expect(url.searchParams.get('firstdate')).toBe('2020-01-01');
    expect(url.searchParams.get('lastdate')).toBe('2020-12-31');
  });

  it('corta lastdate en "hoy" cuando el anio pedido es el anio en curso (nunca omite el rango)', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(respuestaOk());
    const anioActual = String(anioEnChile());

    await callRoute('uf', anioActual);

    const url = vi.mocked(fetch).mock.calls[0][0] as URL;
    expect(url.searchParams.get('firstdate')).toBe(`${anioActual}-01-01`);
    expect(url.searchParams.get('lastdate')).not.toBeNull();
    expect(url.searchParams.get('lastdate')).not.toBe(`${anioActual}-12-31`);
  });

  describe('el anio en curso se corta en el dia de Chile, no en UTC (DBO-1415)', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('a las 22:30 de Chile lastdate es hoy en Chile, no manana', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      // 22:30 del 11 de diciembre en Santiago = 01:30 del 12 en UTC.
      vi.setSystemTime(new Date('2026-12-12T01:30:00.000Z'));
      vi.mocked(fetch).mockResolvedValueOnce(respuestaOk());

      await callRoute('uf', '2026');

      const url = vi.mocked(fetch).mock.calls[0][0] as URL;
      expect(url.searchParams.get('lastdate')).toBe('2026-12-11');
    });

    it('el 31 de diciembre a las 23:00 de Chile el anio siguiente todavia es invalido', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2027-01-01T02:00:00.000Z'));

      const futuro = await callRoute('uf', '2027');
      expect(futuro.status).toBe(400);

      vi.mocked(fetch).mockResolvedValueOnce(respuestaOk());
      await callRoute('uf', '2026');
      const url = vi.mocked(fetch).mock.calls[0][0] as URL;
      expect(url.searchParams.get('lastdate')).toBe('2026-12-31');
    });
  });

  it('responde 400 cuando el codigo no es un indicador soportado', async () => {
    const response = await callRoute('no-existe', '2026');

    expect(response.status).toBe(400);
    const body = (await response.json()) as { error: string };
    expect(body.error).toContain('codigo invalido');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('responde 400 cuando el anio no es un numero de 4 digitos valido', async () => {
    const response = await callRoute('uf', '26');

    expect(response.status).toBe(400);
    const body = (await response.json()) as { error: string };
    expect(body.error).toContain('anio invalido');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('responde 400 cuando el anio esta fuera del rango permitido', async () => {
    const response = await callRoute('uf', '1969');

    expect(response.status).toBe(400);
    const body = (await response.json()) as { error: string };
    expect(body.error).toContain('anio invalido');
  });

  describe('502 sin detalles internos', () => {
    const MENSAJE_GENERICO = 'No se pudo obtener el indicador desde el Banco Central';

    function respuestaHtml(): Response {
      return {
        arrayBuffer: async () => bufferLatin1('<html><body>Servicio en mantencion</body></html>'),
      } as Response;
    }

    async function expectErrorGenerico(response: Response) {
      expect(response.status).toBe(502);
      const body = (await response.json()) as { error: string };
      expect(body.error).toBe(MENSAJE_GENERICO);
      return body.error;
    }

    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('Banco Central con Codigo distinto de 0 (HTTP 200): no expone codigo, serie, Codigo ni Descripcion', async () => {
      vi.mocked(fetch).mockResolvedValueOnce(respuestaError());

      const error = await expectErrorGenerico(await callRoute('dolar', '2020'));

      expect(error).not.toContain('dolar');
      expect(error).not.toContain('F073.TCO.PRE.Z.D');
      expect(error).not.toContain('-50');
      expect(error).not.toContain('internal error');
    });

    it('error de red: no expone el mensaje de la excepcion', async () => {
      vi.mocked(fetch).mockRejectedValueOnce(new Error('fetch failed: ECONNRESET'));

      const error = await expectErrorGenerico(await callRoute('dolar', '2020'));

      expect(error).not.toContain('fetch failed');
      expect(error).not.toContain('ECONNRESET');
    });

    it('sin credenciales: no expone los nombres de las variables de entorno', async () => {
      vi.unstubAllEnvs();
      vi.stubEnv('BCENTRAL_USER', '');
      vi.stubEnv('BCENTRAL_PASS', '');

      const error = await expectErrorGenerico(await callRoute('dolar', '2020'));

      expect(error).not.toContain('BCENTRAL');
      expect(fetch).not.toHaveBeenCalled();
    });

    it('un body que no es JSON responde el mismo 502 generico', async () => {
      vi.mocked(fetch).mockResolvedValueOnce(respuestaHtml());

      const error = await expectErrorGenerico(await callRoute('dolar', '2020'));

      expect(error).not.toContain('Unexpected token');
      expect(error).not.toContain('JSON');
    });

    it('el detalle queda en el log del servidor, sin credenciales ni la URL', async () => {
      vi.mocked(fetch).mockResolvedValueOnce(respuestaError());

      await callRoute('dolar', '2020');

      expect(console.error).toHaveBeenCalledTimes(1);
      const log = vi.mocked(console.error).mock.calls[0].map(String).join(' ');
      expect(log).toContain('dolar');
      expect(log).toContain('F073.TCO.PRE.Z.D');
      expect(log).toContain('-50');
      expect(log).not.toContain('usuario-test');
      expect(log).not.toContain('clave-test');
      expect(log).not.toContain('si3.bcentral.cl');
    });
  });

  describe('Cache-Control', () => {
    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('un anio cerrado se guarda en el CDN 7 dias, la misma ventana que la cache de la serie', async () => {
      vi.mocked(fetch).mockResolvedValueOnce(respuestaOk());

      const response = await callRoute('uf', '2020');

      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe(
        'public, s-maxage=604800, stale-while-revalidate=604800',
      );
    });

    it.each([
      ['diaria', 'dolar', 3600],
      ['mensual', 'ipc', 21600],
    ])(
      'el anio en curso de una serie %s usa el TTL de su frecuencia',
      async (_frecuencia, codigo, ttl) => {
        vi.mocked(fetch).mockResolvedValueOnce(respuestaOk());

        const response = await callRoute(codigo, String(anioEnChile()));

        expect(response.status).toBe(200);
        expect(response.headers.get('cache-control')).toBe(
          `public, s-maxage=${ttl}, stale-while-revalidate=${ttl}`,
        );
      },
    );

    it.each([
      ['codigo invalido', 'no-existe', '2020'],
      ['anio invalido', 'uf', 'abcd'],
      ['anio fuera de rango', 'uf', '1800'],
    ])('los 400 por %s llevan no-store', async (_caso, codigo, anio) => {
      const response = await callRoute(codigo, anio);

      expect(response.status).toBe(400);
      expect(response.headers.get('cache-control')).toBe('no-store');
    });

    it('los 502 por error del Banco Central llevan no-store', async () => {
      vi.mocked(fetch).mockResolvedValueOnce(respuestaError());

      const response = await callRoute('dolar', '2020');

      expect(response.status).toBe(502);
      expect(response.headers.get('cache-control')).toBe('no-store');
    });

    it('los 502 por error de red llevan no-store', async () => {
      vi.mocked(fetch).mockRejectedValueOnce(new Error('fetch failed'));

      const response = await callRoute('dolar', '2020');

      expect(response.status).toBe(502);
      expect(response.headers.get('cache-control')).toBe('no-store');
    });
  });
});
