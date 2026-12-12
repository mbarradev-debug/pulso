import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ATRIBUTO_AVISO_CERRADO,
  AVISO_EXTENSION_STORAGE_KEY,
  SCRIPT_AVISO_EXTENSION,
} from '@/lib/aviso-extension';

function ejecutarScript() {
  // Se ejecuta tal como lo hace el navegador al leer el <script> inline.
  new Function(SCRIPT_AVISO_EXTENSION)();
}

describe('SCRIPT_AVISO_EXTENSION', () => {
  afterEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute(ATRIBUTO_AVISO_CERRADO);
    vi.restoreAllMocks();
  });

  it('mantiene la clave y el formato historicos', () => {
    expect(AVISO_EXTENSION_STORAGE_KEY).toBe('pulso.aviso-extension-cerrado');
  });

  it("marca <html> cuando el aviso esta cerrado ('1')", () => {
    window.localStorage.setItem(AVISO_EXTENSION_STORAGE_KEY, '1');

    ejecutarScript();

    expect(document.documentElement.hasAttribute(ATRIBUTO_AVISO_CERRADO)).toBe(true);
  });

  it.each([
    ['sin preferencia guardada', null],
    ["con el valor '0'", '0'],
  ])('no marca <html> %s', (_caso, valor) => {
    if (valor !== null) window.localStorage.setItem(AVISO_EXTENSION_STORAGE_KEY, valor);

    ejecutarScript();

    expect(document.documentElement.hasAttribute(ATRIBUTO_AVISO_CERRADO)).toBe(false);
  });

  it('no lanza si localStorage no esta disponible', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });

    expect(ejecutarScript).not.toThrow();
    expect(document.documentElement.hasAttribute(ATRIBUTO_AVISO_CERRADO)).toBe(false);
  });
});
