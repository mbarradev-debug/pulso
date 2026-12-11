// API contract for GET /api/indicadores/[codigo]/[anio] (see AGENTS.md).
// Change this suite only with explicit approval: other apps, including the
// Chrome extension, depend on what it checks. It mocks only the global fetch
// to Banco Central.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  NOMBRES_Y_UNIDADES,
  esFechaISO,
  respuestaErrorBanco,
  respuestaSegunSerie,
} from '@/app/api/indicadores/_contract/fixtures';
import { INDICADOR_CODIGOS } from '@/types/indicador';

const CAMPOS_SERIE = ['codigo', 'nombre', 'serie', 'unidad_medida'];
const CAMPOS_PUNTO = ['fecha', 'valor'];

async function llamarHistorico(codigo: string, anio: string): Promise<Response> {
  const { GET } = await import('@/app/api/indicadores/[codigo]/[anio]/route');
  const request = new Request(`http://localhost:3000/api/indicadores/${codigo}/${anio}`);
  return GET(request, { params: Promise.resolve({ codigo, anio }) });
}

async function expectError(response: Response, status: number) {
  expect(response.status).toBe(status);
  expect(response.headers.get('content-type')).toMatch(/^application\/json/);
  const body = (await response.json()) as Record<string, unknown>;
  expect(Object.keys(body)).toEqual(['error']);
  expect(typeof body.error).toBe('string');
}

describe('contract: GET /api/indicadores/[codigo]/[anio]', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('fetch', vi.fn());
    vi.stubEnv('BCENTRAL_USER', 'usuario-test');
    vi.stubEnv('BCENTRAL_PASS', 'clave-test');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  describe('200', () => {
    beforeEach(() => {
      vi.mocked(fetch).mockImplementation(async (input) => respuestaSegunSerie(input));
    });

    it.each(INDICADOR_CODIGOS)(
      '"%s" responds 200 with a SerieHistorica and nothing else',
      async (codigo) => {
        const response = await llamarHistorico(codigo, '2020');

        expect(response.status).toBe(200);
        expect(response.headers.get('content-type')).toMatch(/^application\/json/);

        const body = (await response.json()) as Record<string, unknown>;
        expect(Object.keys(body).sort()).toEqual(CAMPOS_SERIE);
        expect(body.codigo).toBe(codigo);
        expect(body.nombre).toBe(NOMBRES_Y_UNIDADES[codigo].nombre);
        expect(body.unidad_medida).toBe(NOMBRES_Y_UNIDADES[codigo].unidad_medida);

        expect(Array.isArray(body.serie)).toBe(true);
        const serie = body.serie as Record<string, unknown>[];
        expect(serie.length).toBeGreaterThan(0);
        serie.forEach((punto) => {
          expect(Object.keys(punto).sort()).toEqual(CAMPOS_PUNTO);
          expect(esFechaISO(punto.fecha)).toBe(true);
          expect(typeof punto.valor).toBe('number');
          expect(Number.isFinite(punto.valor)).toBe(true);
        });
      },
    );
  });

  describe('400', () => {
    const anioSiguiente = String(new Date().getFullYear() + 1);

    it.each([
      ['an unknown codigo', 'no-existe', '2020'],
      ['an anio with letters', 'uf', '20a0'],
      ['a 3-digit anio', 'uf', '999'],
      ['a 5-digit anio', 'uf', '20200'],
      ['an anio before 1970', 'uf', '1969'],
      ['an anio after the current year', 'uf', anioSiguiente],
    ])('responds 400 with { error: string } for %s', async (_caso, codigo, anio) => {
      const response = await llamarHistorico(codigo, anio);

      await expectError(response, 400);
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  describe('502', () => {
    it('responds 502 with { error: string } when Banco Central returns Codigo != 0', async () => {
      vi.mocked(fetch).mockImplementation(async () => respuestaErrorBanco());

      await expectError(await llamarHistorico('dolar', '2020'), 502);
    });

    it('responds 502 with { error: string } on a network error', async () => {
      vi.mocked(fetch).mockRejectedValue(new TypeError('fetch failed'));

      await expectError(await llamarHistorico('dolar', '2020'), 502);
    });
  });
});
