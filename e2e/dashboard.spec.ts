import { expect, test } from '@playwright/test';
import { mockIndicadoresApi } from './mocks';

test.beforeEach(async ({ page }) => {
  // Toda la API de indicadores queda mockeada a nivel de Playwright: estos
  // tests nunca dependen de que el servicio externo este disponible.
  await mockIndicadoresApi(page);
});

test('carga el dashboard y muestra al menos un indicador con valor visible', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Indicadores Chile' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ver historico de uf' })).toBeVisible();
  await expect(page.getByText('$40.000')).toBeVisible();
});

test('marcar un indicador como favorito lo mueve al inicio y persiste tras recargar', async ({
  page,
}) => {
  await page.goto('/');

  const cards = page.getByRole('button', { name: /^Ver historico de /i });
  const dolarCard = page.getByRole('button', { name: 'Ver historico de dolar', exact: true });

  // "dolar" no es el primer indicador por defecto.
  await expect(cards.first()).not.toHaveAccessibleName('Ver historico de dolar');

  await dolarCard.getByRole('button', { name: 'Marcar como favorito' }).click();

  await expect(cards.first()).toHaveAccessibleName('Ver historico de dolar');

  await page.reload();

  await expect(cards.first()).toHaveAccessibleName('Ver historico de dolar');
});

test('el conversor calcula el resultado esperado al ingresar un monto', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('button', { name: 'Conversor' }).click();

  const montoInput = page.getByLabel('Monto en CLP');
  await montoInput.fill('50000');

  // UF mockeada en 40.000: 50.000 / 40.000 = 1,25
  await expect(page.getByText('Equivalente en UF')).toBeVisible();
  await expect(page.getByText('1,25')).toBeVisible();
});

test('la libra de cobre se muestra en dolares y no se ofrece en el conversor', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByText('US$6,00')).toBeVisible();

  await page.getByRole('button', { name: 'Conversor' }).click();
  await expect(page.getByLabel('Indicador').locator('option[value="uf"]')).toHaveCount(1);
  await expect(page.getByLabel('Indicador').locator('option[value="libra_cobre"]')).toHaveCount(0);
  await expect(page.getByLabel('Indicador').locator('option[value="dolar"]')).toHaveCount(1);
});
