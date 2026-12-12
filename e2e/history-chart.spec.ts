import { expect, test } from '@playwright/test';
import { mockIndicadoresApi } from './mocks';

test.beforeEach(async ({ page }) => {
  await mockIndicadoresApi(page);
});

test('el grafico carga despues de la hidratacion y cambia de rango', async ({ page }) => {
  await page.goto('/');

  // El HTML inicial no trae el grafico: llega en un chunk diferido.
  const html = await (await page.request.get('/')).text();
  expect(html).toContain('data-testid="history-chart-placeholder"');
  expect(html).not.toContain('<canvas');

  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.getByTestId('history-chart-placeholder')).toHaveCount(0);

  const rango1A = page.getByRole('button', { name: 'Ver rango 1A' });
  await rango1A.click();
  await expect(rango1A).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('canvas')).toBeVisible();
});

test('el placeholder ocupa el mismo alto que el grafico: la pagina no salta', async ({ page }) => {
  // Retrasa los chunks pedidos despues de la carga inicial (el de Chart.js
  // entre ellos) para medir el placeholder antes de que aparezca el grafico.
  let cargaInicialTerminada = false;
  page.on('load', () => {
    cargaInicialTerminada = true;
  });
  await page.route('**/_next/static/chunks/**', async (route) => {
    if (cargaInicialTerminada) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    await route.continue();
  });

  await page.goto('/');
  const placeholder = page.getByTestId('history-chart-placeholder');
  await expect(placeholder).toBeVisible();
  const altoPlaceholder = (await placeholder.boundingBox())?.height;

  await expect(page.locator('canvas')).toBeVisible();
  const tarjeta = page.locator('div.rounded.border', { has: page.locator('canvas') });
  const altoGrafico = (await tarjeta.boundingBox())?.height;

  expect(altoPlaceholder).toBeDefined();
  expect(altoGrafico).toBeDefined();
  expect(Math.abs((altoPlaceholder ?? 0) - (altoGrafico ?? 0))).toBeLessThanOrEqual(1);
});
