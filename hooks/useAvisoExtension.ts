'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { AVISO_EXTENSION_STORAGE_KEY } from '@/lib/aviso-extension';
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

export function useAvisoExtension() {
  const cerrado = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);

  const cerrarAviso = useCallback(() => {
    store.set(true);
  }, []);

  return { cerrado, cerrarAviso };
}
