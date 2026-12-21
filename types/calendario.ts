// Tipos de GET /api/calendario. Es un endpoint aparte del contrato congelado
// de /api/indicadores (ver AGENTS.md y docs/api.md).

// rpm: Reunion de Politica Monetaria. ipom: Informe de Politica Monetaria.
// rpf: Reunion de Politica Financiera. ief: Informe de Estabilidad Financiera.
// ipc: publicacion del IPC por el INE (sin datos todavia: el INE no ha
// publicado su calendario 2027, ver docs/api.md).
export const HITO_TIPOS = ['rpm', 'ipom', 'rpf', 'ief', 'ipc'] as const;

export type HitoTipo = (typeof HITO_TIPOS)[number];

export interface Hito {
  // Dia del hito, como en el resto de la API: un dia calendario de Chile
  // enviado como medianoche UTC. En las reuniones de dos dias es el segundo,
  // cuando se publica la decision.
  fecha: string;
  tipo: HitoTipo;
  titulo: string;
  // URL de la publicacion oficial de donde sale la fecha.
  fuente: string;
}
