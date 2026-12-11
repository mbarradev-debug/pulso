// API contract for GET /api/indicadores (see AGENTS.md). Change this suite
// only with explicit approval: other apps, including the Chrome extension,
// depend on what it checks. It mocks only the global fetch to Banco Central.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  NOMBRES_Y_UNIDADES,
  esFechaISO,
  respuestaErrorBanco,
  respuestaSegunSerie,
} from '@/app/api/indicadores/_contract/fixtures';
import { INDICADOR_CODIGOS } from '@/types/indicador';

const CAMPOS_INDICADOR = ['codigo', 'fecha', 'nombre', 'unidad_medida', 'valor'];

// The snapshot keeps an in-memory per-indicator fallback at module level, so
// every test imports a fresh copy of the route.
async function llamarSnapshot(): Promise<Response> {
  const { GET } = await import('@/app/api/indicadores/route');
  return GET();
}

function expectJson(response: Response) {
  expect(response.headers.get('content-type')).toMatch(/^application\/json/);
}

describe('contract: GET /api/indicadores', () => {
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

    it('responds 200 with application/json', async () => {
      const response = await llamarSnapshot();

      expect(response.status).toBe(200);
      expectJson(response);
    });

    it('has version, autor and fecha, plus one key per indicator code and nothing else', async () => {
      const body = (await (await llamarSnapshot()).json()) as Record<string, unknown>;

      expect(Object.keys(body).sort()).toEqual(
        ['autor', 'fecha', 'version', ...INDICADOR_CODIGOS].sort(),
      );
      expect(typeof body.version).toBe('string');
      expect(typeof body.autor).toBe('string');
      expect(esFechaISO(body.fecha)).toBe(true);
    });

    it.each(INDICADOR_CODIGOS)('"%s" is an Indicador with exactly its 5 fields', async (codigo) => {
      const body = (await (await llamarSnapshot()).json()) as Record<string, unknown>;
      const indicador = body[codigo] as Record<string, unknown>;

      expect(Object.keys(indicador).sort()).toEqual(CAMPOS_INDICADOR);
      expect(indicador.codigo).toBe(codigo);
      expect(indicador.nombre).toBe(NOMBRES_Y_UNIDADES[codigo].nombre);
      expect(indicador.unidad_medida).toBe(NOMBRES_Y_UNIDADES[codigo].unidad_medida);
      expect(esFechaISO(indicador.fecha)).toBe(true);
      expect(typeof indicador.valor).toBe('number');
      expect(Number.isFinite(indicador.valor)).toBe(true);
    });
  });

  describe('502', () => {
    it('responds 502 with exactly { error: string } when all 10 series fail', async () => {
      vi.mocked(fetch).mockImplementation(async () => respuestaErrorBanco());

      const response = await llamarSnapshot();
      const body = (await response.json()) as Record<string, unknown>;

      expect(response.status).toBe(502);
      expectJson(response);
      expect(Object.keys(body)).toEqual(['error']);
      expect(typeof body.error).toBe('string');
    });
  });
});
