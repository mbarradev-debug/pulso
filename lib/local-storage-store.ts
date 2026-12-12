// Store de una preferencia guardada en localStorage, para usar con
// useSyncExternalStore. Lo comparten useFavoritos y useAvisoExtension: cada
// uno define su clave, como leer y escribir el valor, y que valor usa el
// servidor (que no tiene localStorage).
//
// - El valor se lee de localStorage la primera vez que se pide y queda en
//   memoria; getSnapshot devuelve siempre la misma referencia mientras no
//   cambie, como exige useSyncExternalStore.
// - Si localStorage no esta disponible (modo privado, cuota excedida), lee
//   el valor por defecto (parse(null)) y las escrituras se ignoran.
// - Un cambio hecho en otra pestana llega por el evento `storage`.

export interface OpcionesStoreLocal<T> {
  clave: string;
  // Recibe el texto guardado, o null si no hay nada (o no se pudo leer).
  parse: (raw: string | null) => T;
  serialize: (valor: T) => string;
  valorServidor: T;
}

export interface StoreLocal<T> {
  getSnapshot: () => T;
  getServerSnapshot: () => T;
  subscribe: (onStoreChange: () => void) => () => void;
  set: (valor: T) => void;
}

export function crearStoreLocal<T>({
  clave,
  parse,
  serialize,
  valorServidor,
}: OpcionesStoreLocal<T>): StoreLocal<T> {
  let cache: T = valorServidor;
  let cacheInicializada = false;
  const listeners = new Set<() => void>();

  function leer(): T {
    try {
      return parse(window.localStorage.getItem(clave));
    } catch {
      return parse(null);
    }
  }

  function escribir(valor: T) {
    try {
      window.localStorage.setItem(clave, serialize(valor));
    } catch {
      // localStorage no disponible: el valor queda solo en memoria.
    }
  }

  function getSnapshot(): T {
    if (!cacheInicializada) {
      cache = leer();
      cacheInicializada = true;
    }
    return cache;
  }

  function getServerSnapshot(): T {
    return valorServidor;
  }

  function subscribe(onStoreChange: () => void) {
    listeners.add(onStoreChange);
    const handleStorage = (event: StorageEvent) => {
      if (event.key === clave) {
        cache = parse(event.newValue);
        cacheInicializada = true;
        onStoreChange();
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      listeners.delete(onStoreChange);
      window.removeEventListener('storage', handleStorage);
    };
  }

  function set(valor: T) {
    cache = valor;
    cacheInicializada = true;
    escribir(valor);
    listeners.forEach((listener) => listener());
  }

  return { getSnapshot, getServerSnapshot, subscribe, set };
}
