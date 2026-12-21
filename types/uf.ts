import type { SerieHistoricaPunto } from '@/types/indicador';

// Cuerpo 200 de GET /api/uf/proximos: los valores de la UF ya publicados por
// el Banco Central desde manana (hora de Chile) hasta el ultimo dia publicado.
// Es un endpoint aparte para no tocar el contrato congelado de
// /api/indicadores (ver AGENTS.md y docs/api.md).
export interface UfProximos {
  serie: SerieHistoricaPunto[];
}
