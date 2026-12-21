'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { ATRIBUTO_AVISO_INCOMPATIBLE, AVISO_EXTENSION_STORAGE_KEY } from '@/lib/aviso-extension';
import { crearStoreLocal } from '@/lib/local-storage-store';

// El servidor no puede leer localStorage y envia el aviso en el HTML
// (valorServidor: false, "no cerrado"). Para quien ya lo cerro, el script
// SCRIPT_AVISO_EXTENSION (lib/aviso-extension.ts) lo oculta por CSS antes del
// primer pintado, y al hidratar React lo quita.
const store = crearStoreLocal<boolean>({
  clave: AVISO_EXTENSION_STORAGE_KEY,
  parse: (raw) => raw === '1',
  serialize: (cerrado) => (cerrado ? '1' : '0'),
  valorServidor: false,
});

// Si el navegador puede instalar la extension. La decide SCRIPT_AVISO_EXTENSION
// antes del primer pintado y la deja como atributo en <html>; aqui solo se lee,
// para no repetir la deteccion. No cambia durante la visita, asi que no hay
// nada a que suscribirse. El servidor no sabe el navegador: envia el aviso en
// el HTML (true) y el CSS lo oculta a quien no puede instalarla.
const sinSuscripcion = () => () => {};
const esCompatible = () => !document.documentElement.hasAttribute(ATRIBUTO_AVISO_INCOMPATIBLE);
const compatibleEnServidor = () => true;

export function useAvisoExtension() {
  const cerrado = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const compatible = useSyncExternalStore(sinSuscripcion, esCompatible, compatibleEnServidor);

  const cerrarAviso = useCallback(() => {
    store.set(true);
  }, []);

  return { cerrado, compatible, cerrarAviso };
}
