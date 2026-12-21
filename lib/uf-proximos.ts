import { getSerieHistorica } from '@/lib/bcentral-client';
import type { UfProximos } from '@/types/uf';

const ZONA_HORARIA_CHILE = 'America/Santiago';

// La UF se fija por adelantado: con el IPC del mes anterior, el Banco Central
// publica cada dia 9 los valores diarios del 10 de ese mes al 9 del mes
// siguiente. Por eso, en un dia de Chile:
// - del 10 al fin de mes, esta publicado hasta el 9 del mes siguiente;
// - del 1 al 9, solo es seguro que esta publicado hasta el 9 del mes en curso
//   (el dia 9 los valores nuevos pueden aparecer durante el dia; se esperan
//   hasta el 10).
// El tope es necesario porque, pasada la ultima publicacion, el Banco Central
// puede repetir el ultimo valor con statusCode "OK" (ver "Padding" en
// docs/banco-central.md): sin el, esos dias de relleno pasarian por valores
// oficiales.
const DIA_DE_PUBLICACION = 9;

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

// Rango YYYY-MM-DD (inclusive) de los valores futuros ya publicados, o null
// si no hay ninguno (el dia 9: el ultimo dia publicado seguro es hoy).
export function rangoUfPublicada(ahora: Date): { desde: string; hasta: string } | null {
  const hoy = fechaEnChile(ahora);
  const desde = aISO({ ...hoy, dia: hoy.dia + 1 });
  const mesTope = hoy.dia > DIA_DE_PUBLICACION ? hoy.mes + 1 : hoy.mes;
  const hasta = aISO({ anio: hoy.anio, mes: mesTope, dia: DIA_DE_PUBLICACION });
  return desde <= hasta ? { desde, hasta } : null;
}

// Valores de la UF desde manana hasta el ultimo dia publicado. Usa
// getSerieHistorica, asi que hereda su cache (unstable_cache, TTL de serie
// diaria) y sus errores (BancoCentralApiError), que la ruta convierte en 502.
export async function getUfProximos(ahora: Date = new Date()): Promise<UfProximos> {
  const rango = rangoUfPublicada(ahora);
  if (!rango) return { serie: [] };

  const { serie } = await getSerieHistorica('uf', rango.desde, rango.hasta);
  const desde = `${rango.desde}T00:00:00.000Z`;
  const hasta = `${rango.hasta}T00:00:00.000Z`;
  return {
    serie: serie
      .filter((p) => p.fecha >= desde && p.fecha <= hasta)
      .sort((a, b) => a.fecha.localeCompare(b.fecha)),
  };
}
