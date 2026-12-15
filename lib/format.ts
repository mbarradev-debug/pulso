const clpFormatter = new Intl.NumberFormat('es-CL', {
  style: 'currency',
  currency: 'CLP',
  maximumFractionDigits: 0,
});

// Dolares con 2 decimales: en es-CL da "US$5,58", distinto del "$" de CLP.
const usdFormatter = new Intl.NumberFormat('es-CL', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const porcentajeFormatter = new Intl.NumberFormat('es-CL', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

// Dos tipos de fecha:
// - Instantes, como `fecha` del snapshot (la hora en que se armo): se muestran
//   en la hora de Chile, con formatFecha.
// - Fechas de dato, como `fecha` de cada punto de una serie: el Banco Central
//   publica dias de calendario sin hora, y la API los entrega como medianoche
//   UTC ("2026-11-01T00:00:00.000Z" es el 1 de noviembre). Se formatean en
//   UTC, con formatFechaDato y formatFechaDatoCorta: en la hora de Chile (o
//   en la del navegador) caerian en el dia anterior.
const fechaFormatter = new Intl.DateTimeFormat('es-CL', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'America/Santiago',
});

const fechaDatoFormatter = new Intl.DateTimeFormat('es-CL', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

const fechaDatoCortaFormatter = new Intl.DateTimeFormat('es-CL', {
  day: '2-digit',
  month: '2-digit',
  timeZone: 'UTC',
});

const ZERO_PORCENTAJE = porcentajeFormatter.format(0);

export function formatCLP(valor: number): string {
  return clpFormatter.format(valor);
}

export function formatUSD(valor: number): string {
  return usdFormatter.format(valor);
}

export function formatPorcentaje(valor: number): string {
  const magnitud = porcentajeFormatter.format(Math.abs(valor));
  const signo = magnitud === ZERO_PORCENTAJE ? '' : valor > 0 ? '+' : '-';
  return `${signo}${magnitud}%`;
}

export function formatFecha(fecha: string | Date): string {
  const date = typeof fecha === 'string' ? new Date(fecha) : fecha;
  return fechaFormatter.format(date);
}

// Fecha de un dato del Banco Central, ej. "1 de noviembre de 2026".
export function formatFechaDato(fecha: string | Date): string {
  const date = typeof fecha === 'string' ? new Date(fecha) : fecha;
  return fechaDatoFormatter.format(date);
}

// Fecha de un dato en formato corto para el eje del grafico, ej. "11/12".
export function formatFechaDatoCorta(fecha: string | Date): string {
  const date = typeof fecha === 'string' ? new Date(fecha) : fecha;
  return fechaDatoCortaFormatter.format(date);
}

// Formatea segun `unidad_medida` de la API: 'Porcentaje', 'Dolar' (libra de
// cobre, en dolares por libra) y, por defecto, pesos chilenos.
export function formatValorPorUnidad(valor: number, unidadMedida?: string): string {
  if (unidadMedida === 'Porcentaje') {
    return formatPorcentaje(valor);
  }
  if (unidadMedida === 'Dolar') {
    return formatUSD(valor);
  }
  return formatCLP(valor);
}
