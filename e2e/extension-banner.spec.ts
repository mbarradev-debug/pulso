import { devices, expect, test, type Page } from '@playwright/test';
import { mockIndicadoresApi } from './mocks';

const STORAGE_KEY = 'pulso.aviso-extension-cerrado';

test.beforeEach(async ({ page }) => {
  await mockIndicadoresApi(page);
});

// Bloquea el JS de Next: la pagina queda como llega del servidor, sin
// hidratar, igual que en los primeros instantes con la red lenta. El script
// inline del layout si corre, porque viene en el HTML.
async function sinHidratar(page: Page) {
  await page.route('**/_next/static/chunks/**/*.js', (route) => route.abort());
}

async function guardarAvisoCerrado(page: Page) {
  await page.addInitScript((clave) => window.localStorage.setItem(clave, '1'), STORAGE_KEY);
}

const aviso = (page: Page) => page.getByRole('link', { name: 'Pulso UF y Dólar' });
const titulo = (page: Page) => page.getByRole('heading', { name: 'Indicadores Chile' });

test('si el aviso esta cerrado, no se ve ni antes de hidratar', async ({ page }) => {
  await guardarAvisoCerrado(page);
  await sinHidratar(page);

  await page.goto('/');

  // El aviso viene en el HTML del servidor, pero el CSS lo oculta. (Se busca
  // por atributo: un elemento oculto no aparece en las consultas por rol.)
  const contenedor = page.locator('[data-aviso-extension]');
  await expect(titulo(page)).toBeVisible();
  await expect(contenedor).toHaveCount(1);
  await expect(contenedor).toBeHidden();
});

test('si el aviso esta cerrado, no se ve despues de hidratar y no hay errores de hidratacion', async ({
  page,
}) => {
  // Solo errores de hidratacion de React (en produccion llegan como
  // "Minified React error #418/#423/#425"). Fuera de Vercel, el script de
  // Vercel Analytics da 404 y no es parte de lo que se prueba aqui.
  const errores: string[] = [];
  const esDeHidratacion = (texto: string) => /hydrat|Minified React error/i.test(texto);
  page.on('console', (mensaje) => {
    if (mensaje.type() === 'error' && esDeHidratacion(mensaje.text())) {
      errores.push(mensaje.text());
    }
  });
  page.on('pageerror', (error) => {
    if (esDeHidratacion(error.message)) errores.push(error.message);
  });
  await guardarAvisoCerrado(page);

  await page.goto('/');

  await expect(page.getByText('$40.000')).toBeVisible();
  await expect(aviso(page)).toHaveCount(0);
  expect(errores).toEqual([]);
});

test('si el aviso no esta cerrado, se ve desde el HTML y nada se desplaza al hidratar', async ({
  page,
}) => {
  await sinHidratar(page);
  await page.goto('/');
  await expect(aviso(page)).toBeVisible();
  const yAntes = (await titulo(page).boundingBox())?.y;

  await page.unroute('**/_next/static/chunks/**/*.js');
  await page.goto('/');
  await expect(page.getByText('$40.000')).toBeVisible();
  await expect(aviso(page)).toBeVisible();
  const yDespues = (await titulo(page).boundingBox())?.y;

  expect(yAntes).toBeDefined();
  expect(yDespues).toBe(yAntes);
});

test('en Chrome de escritorio el enlace del aviso lleva los UTM', async ({ page }) => {
  await page.goto('/');

  const href = await aviso(page).getAttribute('href');
  const url = new URL(href ?? '');
  expect(url.searchParams.get('utm_source')).toBe('pulso');
  expect(url.searchParams.get('utm_medium')).toBe('web');
  expect(url.searchParams.get('utm_campaign')).toBe('aviso-extension');
});

test.describe('en un celular', () => {
  // Solo lo que emula el dispositivo; defaultBrowserType no se puede cambiar
  // dentro de un describe.
  const { userAgent, viewport, deviceScaleFactor, isMobile, hasTouch } = devices['Pixel 7'];
  test.use({ userAgent, viewport, deviceScaleFactor, isMobile, hasTouch });

  test('el aviso no se ve ni antes de hidratar', async ({ page }) => {
    await sinHidratar(page);

    await page.goto('/');

    const contenedor = page.locator('[data-aviso-extension]');
    await expect(titulo(page)).toBeVisible();
    await expect(contenedor).toHaveCount(1);
    await expect(contenedor).toBeHidden();
  });

  test('el aviso no se renderiza despues de hidratar y no hay errores de hidratacion', async ({
    page,
  }) => {
    const errores: string[] = [];
    const esDeHidratacion = (texto: string) => /hydrat|Minified React error/i.test(texto);
    page.on('console', (mensaje) => {
      if (mensaje.type() === 'error' && esDeHidratacion(mensaje.text())) {
        errores.push(mensaje.text());
      }
    });
    page.on('pageerror', (error) => {
      if (esDeHidratacion(error.message)) errores.push(error.message);
    });

    await page.goto('/');

    await expect(page.getByText('$40.000')).toBeVisible();
    await expect(page.locator('[data-aviso-extension]')).toHaveCount(0);
    expect(errores).toEqual([]);
  });
});
