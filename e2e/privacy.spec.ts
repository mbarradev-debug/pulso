import { expect, test } from '@playwright/test';

// The Chrome extension's store listing links to this static page, so it has
// to keep listing everything the extension may store in the browser.
test('/privacy.html describes what the extension stores and its network use', async ({ page }) => {
  const response = await page.goto('/privacy.html');
  expect(response?.status()).toBe(200);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Política de privacidad');
  const texto = await page.locator('main').innerText();
  for (const frase of [
    'Tus preferencias',
    'el tema (claro, oscuro o según el sistema)',
    'Los últimos valores recibidos',
    'Una copia temporal de los historiales',
    'Los montos que tú decidas guardar',
    'nunca sale de tu dispositivo',
    'una vez por hora',
    'parámetros de campaña',
  ]) {
    expect(texto, frase).toContain(frase);
  }
});
