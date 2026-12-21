import type { Hito } from '@/types/calendario';

// Calendario de hitos economicos que sirve GET /api/calendario. Se actualiza a
// mano una vez al anio, cuando el Banco Central y el INE publican el
// calendario del anio siguiente (ver "Updating the calendar" en el README).
// Cada fecha se copia de la fuente oficial citada en `fuente`; nunca se
// calcula ni se deduce.

const FUENTE_BANCO_CENTRAL_2027 =
  'https://www.bcentral.cl/en/web/banco-central/news-and-publications/press/monetary-and-financial-policy-calendar';

function hito(
  fecha: string,
  tipo: Hito['tipo'],
  titulo: string,
  fuente: string = FUENTE_BANCO_CENTRAL_2027,
): Hito {
  return { fecha: `${fecha}T00:00:00.000Z`, tipo, titulo, fuente };
}

const RPM = 'Reunión de Política Monetaria';
const IPOM = 'Informe de Política Monetaria (IPoM)';
const RPF = 'Reunión de Política Financiera';
const IEF = 'Informe de Estabilidad Financiera (IEF)';

// 2027, Banco Central de Chile. Las minutas de las reuniones no estan
// incluidas: el Banco Central aun no publica sus fechas. El IPC queda
// pendiente hasta que el INE publique su calendario 2027.
export const CALENDARIO_HITOS: readonly Hito[] = [
  hito('2027-01-26', 'rpm', `${RPM} (25 y 26 de enero)`),
  hito('2027-03-30', 'rpm', `${RPM} (30 de marzo)`),
  hito('2027-03-31', 'ipom', `${IPOM} de marzo`),
  hito('2027-04-27', 'rpm', `${RPM} (26 y 27 de abril)`),
  hito('2027-05-18', 'rpf', `${RPF} (17 y 18 de mayo)`),
  hito('2027-05-19', 'ief', `${IEF} del primer semestre`),
  hito('2027-06-15', 'rpm', `${RPM} (15 de junio)`),
  hito('2027-06-16', 'ipom', `${IPOM} de junio`),
  hito('2027-07-27', 'rpm', `${RPM} (26 y 27 de julio)`),
  hito('2027-08-31', 'rpm', `${RPM} (31 de agosto)`),
  hito('2027-09-01', 'ipom', `${IPOM} de septiembre`),
  hito('2027-10-26', 'rpm', `${RPM} (25 y 26 de octubre)`),
  hito('2027-11-16', 'rpf', `${RPF} (15 y 16 de noviembre)`),
  hito('2027-11-17', 'ief', `${IEF} del segundo semestre`),
  hito('2027-12-14', 'rpm', `${RPM} (14 de diciembre)`),
  hito('2027-12-15', 'ipom', `${IPOM} de diciembre`),
];
