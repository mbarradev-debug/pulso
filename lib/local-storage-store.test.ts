import { afterEach, describe, expect, it, vi } from 'vitest';
import { crearStoreLocal } from '@/lib/local-storage-store';

const CLAVE = 'pulso.test-store';

function crearStore() {
  return crearStoreLocal<number[]>({
    clave: CLAVE,
    parse: (raw) => (raw ? (JSON.parse(raw) as number[]) : []),
    serialize: (valor) => JSON.stringify(valor),
    valorServidor: [],
  });
}

describe('crearStoreLocal', () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('lee el valor guardado la primera vez y devuelve la misma referencia despues', () => {
    window.localStorage.setItem(CLAVE, '[1,2]');
    const store = crearStore();

    const primera = store.getSnapshot();

    expect(primera).toEqual([1, 2]);
    expect(store.getSnapshot()).toBe(primera);
  });

  it('sin nada guardado usa el valor por defecto de parse(null)', () => {
    expect(crearStore().getSnapshot()).toEqual([]);
  });

  it('el servidor recibe valorServidor', () => {
    window.localStorage.setItem(CLAVE, '[1]');
    expect(crearStore().getServerSnapshot()).toEqual([]);
  });

  it('set guarda en localStorage, actualiza el snapshot y avisa a los suscriptores', () => {
    const store = crearStore();
    const listener = vi.fn();
    store.subscribe(listener);

    store.set([3]);

    expect(window.localStorage.getItem(CLAVE)).toBe('[3]');
    expect(store.getSnapshot()).toEqual([3]);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('si localStorage no esta disponible, lee el valor por defecto y set no lanza', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    const store = crearStore();

    expect(store.getSnapshot()).toEqual([]);
    expect(() => store.set([4])).not.toThrow();
    expect(store.getSnapshot()).toEqual([4]);
  });

  it('se sincroniza con otra pestana por el evento storage de su clave', () => {
    const store = crearStore();
    store.getSnapshot();
    const listener = vi.fn();
    const desuscribir = store.subscribe(listener);

    window.dispatchEvent(new StorageEvent('storage', { key: 'otra-clave', newValue: '[9]' }));
    expect(listener).not.toHaveBeenCalled();

    window.dispatchEvent(new StorageEvent('storage', { key: CLAVE, newValue: '[5,6]' }));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot()).toEqual([5, 6]);

    desuscribir();
    window.dispatchEvent(new StorageEvent('storage', { key: CLAVE, newValue: '[7]' }));
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
