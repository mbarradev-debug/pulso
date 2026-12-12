'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { AVISO_EXTENSION_STORAGE_KEY as STORAGE_KEY } from '@/lib/aviso-extension';

let cache = false;
let cacheInitialized = false;
const listeners = new Set<() => void>();

function readFromStorage(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeToStorage(cerrado: boolean) {
  try {
    window.localStorage.setItem(STORAGE_KEY, cerrado ? '1' : '0');
  } catch {
    // localStorage no disponible (modo privado, cuota excedida, etc.)
  }
}

function getSnapshot(): boolean {
  if (!cacheInitialized) {
    cache = readFromStorage();
    cacheInitialized = true;
  }
  return cache;
}

// El servidor no puede leer localStorage y envia el aviso en el HTML. Para
// quien ya lo cerro, el script SCRIPT_AVISO_EXTENSION (lib/aviso-extension.ts)
// lo oculta por CSS antes del primer pintado, y al hidratar React lo quita.
function getServerSnapshot(): boolean {
  return false;
}

function subscribe(onStoreChange: () => void) {
  listeners.add(onStoreChange);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      cache = event.newValue === '1';
      onStoreChange();
    }
  };
  window.addEventListener('storage', handleStorage);
  return () => {
    listeners.delete(onStoreChange);
    window.removeEventListener('storage', handleStorage);
  };
}

export function useAvisoExtension() {
  const cerrado = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const cerrarAviso = useCallback(() => {
    cache = true;
    cacheInitialized = true;
    writeToStorage(true);
    listeners.forEach((listener) => listener());
  }, []);

  return { cerrado, cerrarAviso };
}
