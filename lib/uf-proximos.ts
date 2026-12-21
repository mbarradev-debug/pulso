import { getSerieHistorica } from '@/lib/bcentral-client';
import type { SerieHistoricaPunto } from '@/types/indicador';
import type { UfProximos } from '@/types/uf';

const ZONA_HORARIA_CHILE = 'America/Santiago';

// La UF se fija por adelantado: con el IPC del mes anterior (que el INE
// publica el dia 8, o el dia habil anterior), el Banco Central publica la
// tabla del 10 de ese mes al 9 del mes siguiente, a mas tardar el dia 9.
// Por eso, en un dia de Chile:
// - del 10 a fin de mes, la tabla vigente llega al 9 del mes siguiente, y
//   esta publicada con certeza;
// - del 1 al 9, es seguro hasta el 9 del mes en curso, y la tabla nueva (del
//   10 en adelante) puede estar publicada o no segun el dia y la hora. No se
//   adivina por calendario: se pide al Banco Central y se acepta si sus datos
//   la muestran (ver tablaNuevaPublicada).
const DIA_FIN_DE_TABLA = 9;

interface FechaCalendario {
  anio: number;
  mes: number; // 1-12
  dia: number;
}

const formatoFechaChile = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_HORARIA_CHILE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// Dia calendario de Chile en que cae un instante. "Manana" se cuenta en Chile,
// no en UTC: a las 22:00 en Santiago ya es el dia siguiente en UTC.
export function fechaEnChile(ahora: Date): FechaCalendario {
  const partes = formatoFechaChile.formatToParts(ahora);
  const valor = (tipo: Intl.DateTimeFormatPartTypes) =>
    Number(partes.find((p) => p.type === tipo)?.value);
  return { anio: valor('year'), mes: valor('month'), dia: valor('day') };
}

function aISO({ anio, mes, dia }: FechaCalendario): string {
  // Date.UTC normaliza desbordes: dia 32 pasa al mes siguiente, mes 13 al
  // anio siguiente.
  return new Date(Date.UTC(anio, mes - 1, dia)).toISOString().slice(0, 10);
}

export interface VentanaUf {
  // Rango YYYY-MM-DD (inclusive) que se pide al Banco Central.
  firstdate: string;
  lastdate: string;
  // Primer dia que se entrega: manana en Chile.
  desde: string;
  // Hasta donde la tabla esta publicada con certeza por calendario.
  seguroHasta: string;
  // Solo del 1 al 9: el ultimo dia de la tabla vigente (el 9 del mes en curso)
  // y el primero de la tabla nueva (el 10). null del 10 a fin de mes.
  tablaNueva: { ultimoDiaVigente: string; primerDia: string } | null;
}

export function ventanaUf(ahora: Date): VentanaUf {
  const hoy = fechaEnChile(ahora);
  const desde = aISO({ ...hoy, dia: hoy.dia + 1 });
  // En cualquier dia, lo mas lejos que puede haber publicado es el 9 del mes
  // siguiente: del 10 en adelante es la tabla vigente; del 1 al 9, la nueva.
  const lastdate = aISO({ anio: hoy.anio, mes: hoy.mes + 1, dia: DIA_FIN_DE_TABLA });

  if (hoy.dia > DIA_FIN_DE_TABLA) {
    return { firstdate: desde, lastdate, desde, seguroHasta: lastdate, tablaNueva: null };
  }

  const ultimoDiaVigente = aISO({ ...hoy, dia: DIA_FIN_DE_TABLA });
  const primerDia = aISO({ ...hoy, dia: DIA_FIN_DE_TABLA + 1 });
  return {
    // Se pide tambien el dia 9 aunque hoy sea 9, para comparar con el 10.
    firstdate: desde < ultimoDiaVigente ? desde : ultimoDiaVigente,
    lastdate,
    desde,
    seguroHasta: ultimoDiaVigente,
    tablaNueva: { ultimoDiaVigente, primerDia },
  };
}

const iso = (fecha: string) => `${fecha}T00:00:00.000Z`;

// La tabla nueva cuenta como publicada si el Banco Central trae el dia 10 con
// un valor distinto al del 9. El "distinto" descarta el relleno: pasada la
// ultima publicacion, el Banco Central puede repetir el ultimo valor con
// statusCode "OK" (ver "Padding" en docs/banco-central.md). Si el IPC del mes
// fue 0,0 %, la tabla nueva es plana y se confunde con relleno: entonces se
// entrega desde el dia 10, cuando la regla de calendario ya la da por segura.
function tablaNuevaPublicada(
  serie: SerieHistoricaPunto[],
  tablaNueva: NonNullable<VentanaUf['tablaNueva']>,
): boolean {
  const valorEn = (fecha: string) => serie.find((p) => p.fecha === iso(fecha))?.valor;
  const vigente = valorEn(tablaNueva.ultimoDiaVigente);
  const nueva = valorEn(tablaNueva.primerDia);
  return vigente !== undefined && nueva !== undefined && nueva !== vigente;
}

// Valores de la UF desde manana hasta el ultimo dia publicado. Usa
// getSerieHistorica, asi que hereda su cache (unstable_cache, TTL de serie
// diaria: la tabla nueva aparece a mas tardar ~1 h despues de que el Banco
// Central la publica) y sus errores (BancoCentralApiError), que la ruta
// convierte en 502.
export async function getUfProximos(ahora: Date = new Date()): Promise<UfProximos> {
  const ventana = ventanaUf(ahora);
  const { serie } = await getSerieHistorica('uf', ventana.firstdate, ventana.lastdate);

  const hasta =
    ventana.tablaNueva && tablaNuevaPublicada(serie, ventana.tablaNueva)
      ? ventana.lastdate
      : ventana.seguroHasta;
  return {
    serie: serie
      .filter((p) => p.fecha >= iso(ventana.desde) && p.fecha <= iso(hasta))
      .sort((a, b) => a.fecha.localeCompare(b.fecha)),
  };
}
