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

const fechaFormatter = new Intl.DateTimeFormat('es-CL', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'America/Santiago',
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
