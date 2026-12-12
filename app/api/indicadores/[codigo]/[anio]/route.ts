import { NextResponse } from 'next/server';
import {
  BancoCentralApiError,
  getSerieHistorica,
  getTtlSerieHistorica,
} from '@/lib/bcentral-client';
import { INDICADOR_CODIGOS, type IndicadorCodigo } from '@/types/indicador';

// Ruta dinamica: no usa `dynamic = 'force-static'` ni `revalidate`. Con
// segmentos dinamicos eso convertia cada `codigo/anio` en una entrada ISR que
// guardaba en cache tambien los 400 y 502, incluso para rutas invalidas. La
// cache vive en dos lugares:
// - getSerieHistorica guarda la serie con unstable_cache por su TTL (1 h
//   diarias, 6 h mensuales, 7 dias anios cerrados), asi que no se repiten
//   llamadas al Banco Central aunque la ruta se ejecute en cada peticion, y
//   un error del Banco Central nunca queda guardado;
// - las respuestas 200 llevan un Cache-Control para el CDN con ese mismo TTL,
//   y los errores llevan `no-store` para que nunca se guarden.
function cacheControlOk(ttl: number): string {
  return `public, s-maxage=${ttl}, stale-while-revalidate=${ttl}`;
}
const CACHE_CONTROL_ERROR = 'no-store';
const MENSAJE_ERROR_502 = 'No se pudo obtener el indicador desde el Banco Central';

function respuestaError(error: string, status: 400 | 502) {
  return NextResponse.json(
    { error },
    { status, headers: { 'Cache-Control': CACHE_CONTROL_ERROR } },
  );
}

const MIN_ANIO = 1970;

function isIndicadorCodigo(value: string): value is IndicadorCodigo {
  return (INDICADOR_CODIGOS as readonly string[]).includes(value);
}

function fechaISO(date: Date): string {
  return date.toISOString().slice(0, 10);
}

// Banco Central pide rangos de fechas explicitos (firstdate/lastdate), no
// anios calendario. Se deriva el rango del anio pedido: 1 de enero a 31 de
// diciembre, salvo que sea el anio en curso, donde se corta en "hoy" para no
// pedir fechas futuras sin necesidad (ver docs/migracion-banco-central.md).
function rangoDelAnio(anio: number): { firstdate: string; lastdate: string } {
  const hoy = new Date();
  const firstdate = `${anio}-01-01`;
  const finDeAnio = new Date(Date.UTC(anio, 11, 31));
  const lastdate = anio === hoy.getUTCFullYear() ? fechaISO(hoy) : fechaISO(finDeAnio);
  return { firstdate, lastdate };
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ codigo: string; anio: string }> },
) {
  const { codigo, anio } = await params;

  if (!isIndicadorCodigo(codigo)) {
    return respuestaError(
      `codigo invalido: ${codigo}. Valores soportados: ${INDICADOR_CODIGOS.join(', ')}`,
      400,
    );
  }

  const anioNum = /^\d{4}$/.test(anio) ? Number(anio) : NaN;
  const anioMaximo = new Date().getFullYear();
  if (Number.isNaN(anioNum) || anioNum < MIN_ANIO || anioNum > anioMaximo) {
    return respuestaError(
      `anio invalido: ${anio}. Debe ser un numero de 4 digitos entre ${MIN_ANIO} y ${anioMaximo}`,
      400,
    );
  }

  const { firstdate, lastdate } = rangoDelAnio(anioNum);

  try {
    const historico = await getSerieHistorica(codigo, firstdate, lastdate);
    return NextResponse.json(historico, {
      status: 200,
      headers: { 'Cache-Control': cacheControlOk(getTtlSerieHistorica(codigo, lastdate)) },
    });
  } catch (error) {
    // El detalle (serie, Codigo, mensaje original) solo va al log del
    // servidor; el cliente recibe siempre el mismo mensaje generico. Nunca se
    // registra la URL de la peticion: lleva user y pass en el query string.
    if (error instanceof BancoCentralApiError) {
      console.error(
        `Banco Central fallo para ${codigo} (serie ${error.codigoSerie}, Codigo ${error.codigoRespuesta ?? 'N/A'}): ${error.message}`,
      );
    } else {
      console.error(`Error inesperado obteniendo el historico de ${codigo}:`, error);
    }
    return respuestaError(MENSAJE_ERROR_502, 502);
  }
}
