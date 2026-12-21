// Dia calendario de Chile. La API corta "hoy" en America/Santiago y no en UTC:
// a las 22:00 en Santiago ya es el dia siguiente en UTC, y la UF (que se
// publica por adelantado) de manana se colaria como la de hoy (DBO-1415).

const ZONA_HORARIA_CHILE = 'America/Santiago';

export interface FechaCalendario {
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

// Dia calendario de Chile en que cae un instante.
export function fechaEnChile(ahora: Date): FechaCalendario {
  const partes = formatoFechaChile.formatToParts(ahora);
  const valor = (tipo: Intl.DateTimeFormatPartTypes) =>
    Number(partes.find((p) => p.type === tipo)?.value);
  return { anio: valor('year'), mes: valor('month'), dia: valor('day') };
}

// YYYY-MM-DD de un dia calendario. Date.UTC normaliza desbordes: dia 32 pasa
// al mes siguiente, dia 0 al ultimo del mes anterior y mes 13 al anio
// siguiente, asi que sirve para sumar o restar dias.
export function aISO({ anio, mes, dia }: FechaCalendario): string {
  return new Date(Date.UTC(anio, mes - 1, dia)).toISOString().slice(0, 10);
}

// Hoy en Chile como YYYY-MM-DD, el formato de firstdate y lastdate.
export function hoyEnChileISO(ahora: Date = new Date()): string {
  return aISO(fechaEnChile(ahora));
}

// Anio en curso en Chile.
export function anioEnChile(ahora: Date = new Date()): number {
  return fechaEnChile(ahora).anio;
}
