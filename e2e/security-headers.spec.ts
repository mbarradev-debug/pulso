import { expect, test } from '@playwright/test';

// Hits the real server (no page mocks): the headers come from next.config.ts
// and must be present on the page and on the API, whatever the status code.
const RUTAS = [
  '/',
  '/api/indicadores',
  '/api/indicadores/dolar/2025',
  '/api/indicadores/bitcoin/2025',
  '/api/uf/proximos',
  '/api/calendario?desde=2027-01-01',
];

const CABECERAS_ESPERADAS: Record<string, string> = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'DENY',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
};

for (const ruta of RUTAS) {
  test(`${ruta} envia las cabeceras de seguridad y no x-powered-by`, async ({ request }) => {
    const response = await request.get(ruta);
    const headers = response.headers();

    for (const [nombre, valor] of Object.entries(CABECERAS_ESPERADAS)) {
      expect(headers[nombre], nombre).toBe(valor);
    }
    expect(headers['x-powered-by']).toBeUndefined();
  });
}
