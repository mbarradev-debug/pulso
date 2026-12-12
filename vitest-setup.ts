import { AsyncLocalStorage } from 'node:async_hooks';
import { afterEach, beforeEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

// El servidor de Next define globalThis.AsyncLocalStorage al arrancar, y
// next/cache (unstable_cache) lo usa. El entorno jsdom de estos tests no lo
// tiene: se toma el de Node, como hace Next.
(globalThis as { AsyncLocalStorage?: typeof AsyncLocalStorage }).AsyncLocalStorage =
  AsyncLocalStorage;

// No usamos `test.globals` en vitest.config.ts (se importa afterEach explicito
// en cada test), asi que @testing-library/react no detecta un afterEach global
// para desmontar automaticamente: se registra aqui para no dejar el DOM de un
// test filtrando al siguiente.
afterEach(() => {
  cleanup();
});

// unstable_cache (lib/bcentral-client.ts) necesita la cache incremental de
// Next, que fuera de un request la busca en globalThis.__incrementalCache.
// Por defecto se instala una que nunca guarda nada: cada llamada vuelve a
// consultar, igual que sin cache, y ningun test depende de otro. Los tests de
// la cache instalan su propia version en memoria.
const cacheQueNoGuarda = {
  generateSimpleCacheKey: async (clave: string) => clave,
  get: async () => null,
  set: async () => {},
};

beforeEach(() => {
  (globalThis as { __incrementalCache?: unknown }).__incrementalCache = cacheQueNoGuarda;
});
