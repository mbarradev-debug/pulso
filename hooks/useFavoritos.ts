'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { crearStoreLocal } from '@/lib/local-storage-store';
import { INDICADOR_CODIGOS, type IndicadorCodigo } from '@/types/indicador';

// Clave y formato historicos (JSON array de codigos): no cambiarlos, o los
// usuarios perderian sus favoritos.
const STORAGE_KEY = 'pulso.favoritos';

const SIN_FAVORITOS: IndicadorCodigo[] = [];

function parseFavoritos(raw: string | null): IndicadorCodigo[] {
  if (!raw) return SIN_FAVORITOS;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return SIN_FAVORITOS;
    return parsed.filter((codigo): codigo is IndicadorCodigo =>
      (INDICADOR_CODIGOS as readonly string[]).includes(codigo),
    );
  } catch {
    return SIN_FAVORITOS;
  }
}

const store = crearStoreLocal<IndicadorCodigo[]>({
  clave: STORAGE_KEY,
  parse: parseFavoritos,
  serialize: (favoritos) => JSON.stringify(favoritos),
  valorServidor: SIN_FAVORITOS,
});

export function useFavoritos() {
  const favoritos = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );

  const toggleFavorito = useCallback((codigo: IndicadorCodigo) => {
    const current = store.getSnapshot();
    const next = current.includes(codigo)
      ? current.filter((c) => c !== codigo)
      : [...current, codigo];
    store.set(next);
  }, []);

  const esFavorito = useCallback(
    (codigo: IndicadorCodigo) => favoritos.includes(codigo),
    [favoritos],
  );

  return { favoritos, toggleFavorito, esFavorito };
}
