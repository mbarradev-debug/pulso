import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ATRIBUTO_AVISO_CERRADO,
  ATRIBUTO_AVISO_INCOMPATIBLE,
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
    document.documentElement.removeAttribute(ATRIBUTO_AVISO_INCOMPATIBLE);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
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

  describe('deteccion de Chromium de escritorio', () => {
    const CHROME_MAC =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    const EDGE_WINDOWS =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0';
    const CHROME_ANDROID =
      'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
    const CHROME_IPHONE =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.0.0 Mobile/15E148 Safari/604.1';
    const SAFARI_IPHONE =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
    const SAFARI_MAC =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
    const FIREFOX_WINDOWS =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';

    interface UserAgentData {
      brands: { brand: string; version: string }[];
      mobile: boolean;
    }

    function conNavegador(userAgent: string, userAgentData?: UserAgentData) {
      vi.stubGlobal('navigator', { userAgent, userAgentData });
    }

    const incompatible = () => document.documentElement.hasAttribute(ATRIBUTO_AVISO_INCOMPATIBLE);

    it.each([
      ['Chrome en macOS', CHROME_MAC],
      ['Edge en Windows', EDGE_WINDOWS],
    ])('no marca <html> en %s (solo userAgent)', (_caso, ua) => {
      conNavegador(ua);

      ejecutarScript();

      expect(incompatible()).toBe(false);
    });

    it.each([
      ['Chrome en Android', CHROME_ANDROID],
      ['Chrome en iPhone', CHROME_IPHONE],
      ['Safari en iPhone', SAFARI_IPHONE],
      ['Safari en macOS', SAFARI_MAC],
      ['Firefox en Windows', FIREFOX_WINDOWS],
    ])('marca <html> como incompatible en %s', (_caso, ua) => {
      conNavegador(ua);

      ejecutarScript();

      expect(incompatible()).toBe(true);
    });

    it('usa userAgentData cuando existe: Chromium de escritorio es compatible', () => {
      conNavegador(CHROME_MAC, {
        brands: [
          { brand: 'Google Chrome', version: '131' },
          { brand: 'Chromium', version: '131' },
        ],
        mobile: false,
      });

      ejecutarScript();

      expect(incompatible()).toBe(false);
    });

    it('userAgentData.mobile marca incompatible aunque el userAgent parezca de escritorio', () => {
      conNavegador(CHROME_MAC, {
        brands: [{ brand: 'Chromium', version: '131' }],
        mobile: true,
      });

      ejecutarScript();

      expect(incompatible()).toBe(true);
    });

    it('un userAgent movil marca incompatible aunque userAgentData diga escritorio (emulacion)', () => {
      conNavegador(CHROME_ANDROID, {
        brands: [{ brand: 'Chromium', version: '131' }],
        mobile: false,
      });

      ejecutarScript();

      expect(incompatible()).toBe(true);
    });

    it('la deteccion corre aunque localStorage no este disponible', () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('SecurityError');
      });
      conNavegador(CHROME_ANDROID);

      ejecutarScript();

      expect(incompatible()).toBe(true);
    });

    it('no deja variables globales en la pagina', () => {
      conNavegador(CHROME_MAC);

      ejecutarScript();

      expect('u' in globalThis).toBe(false);
      expect('m' in globalThis).toBe(false);
    });
  });
});
