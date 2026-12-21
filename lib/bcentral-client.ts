import { unstable_cache } from 'next/cache';
import { aISO, anioEnChile, fechaEnChile } from '@/lib/fecha-chile';
import type {
  Indicador,
  IndicadorCodigo,
  SerieHistorica,
  SerieHistoricaPunto,
} from '@/types/indicador';

const BASE_URL = 'https://si3.bcentral.cl/SieteRestWS/SieteRestWS.ashx';
const REQUEST_TIMEOUT_MS = 8000;
// Cuanto se guarda cada serie (decision D4). La cache vive en unstable_cache
// (ver getSerieHistorica), no en el Data Cache del fetch: asi solo se guardan
// resultados ya validados y nunca un error del Banco Central.
//
// TTL_SERIE_DIARIA es tambien el `revalidate` de app/page.tsx y el s-maxage
// de /api/indicadores: la home y el snapshot no pueden ser mas frescos que la
// serie mas frecuente. app/page.tsx necesita un literal estatico, asi que ese
// valor se sincroniza a mano.
export const TTL_SERIE_DIARIA = 3600; // 1 h
export const TTL_SERIE_MENSUAL = 21600; // 6 h
export const TTL_ANIO_CERRADO = 604800; // 7 dias: un anio que ya termino no cambia

type Frecuencia = 'diaria' | 'mensual';

interface SerieMeta {
  codigoSerie: string;
  nombre: string;
  unidadMedida: string;
  // Coincide con el sufijo del codigo de serie: .D diaria, .M mensual.
  frecuencia: Frecuencia;
}

// Códigos de serie confirmados contra el catálogo del Banco Central y, salvo
// donde se indica lo contrario, contra una llamada real a GetSeries — ver
// la tabla de series en docs/banco-central.md.
const SERIES: Record<IndicadorCodigo, SerieMeta> = {
  uf: {
    codigoSerie: 'F073.UFF.PRE.Z.D',
    nombre: 'Unidad de fomento (UF)',
    unidadMedida: 'Pesos',
    frecuencia: 'diaria',
  },
  ivp: {
    codigoSerie: 'F073.IVP.PRE.Z.D',
    nombre: 'Indice de valor promedio (IVP)',
    unidadMedida: 'Pesos',
    frecuencia: 'diaria',
  },
  dolar: {
    codigoSerie: 'F073.TCO.PRE.Z.D',
    nombre: 'Dolar observado',
    unidadMedida: 'Pesos',
    frecuencia: 'diaria',
  },
  euro: {
    codigoSerie: 'F072.CLP.EUR.N.O.D',
    nombre: 'Euro',
    unidadMedida: 'Pesos',
    frecuencia: 'diaria',
  },
  ipc: {
    codigoSerie: 'F074.IPC.VAR.Z.Z.C.M',
    nombre: 'Indice de Precios al Consumidor (IPC)',
    unidadMedida: 'Porcentaje',
    frecuencia: 'mensual',
  },
  utm: {
    codigoSerie: 'F073.UTR.PRE.Z.M',
    nombre: 'Unidad Tributaria Mensual (UTM)',
    unidadMedida: 'Pesos',
    frecuencia: 'mensual',
  },
  imacec: {
    codigoSerie: 'F032.IMC.V12.Z.Z.2018.Z.Z.0.M',
    nombre: 'Imacec',
    unidadMedida: 'Porcentaje',
    frecuencia: 'mensual',
  },
  tpm: {
    codigoSerie: 'F022.TPM.TIN.D001.NO.Z.D',
    nombre: 'Tasa de Politica Monetaria (TPM)',
    unidadMedida: 'Porcentaje',
    frecuencia: 'diaria',
  },
  libra_cobre: {
    codigoSerie: 'F019.PPB.PRE.100.D',
    nombre: 'Libra de cobre',
    unidadMedida: 'Dolar',
    frecuencia: 'diaria',
  },
  tasa_desempleo: {
    codigoSerie: 'F049.DES.TAS.INE9.10.M',
    nombre: 'Tasa de desempleo',
    unidadMedida: 'Porcentaje',
    frecuencia: 'mensual',
  },
};

export class BancoCentralApiError extends Error {
  readonly codigoSerie: string;
  readonly codigoRespuesta?: number;

  constructor(message: string, codigoSerie: string, codigoRespuesta?: number) {
    super(message);
    this.name = 'BancoCentralApiError';
    this.codigoSerie = codigoSerie;
    this.codigoRespuesta = codigoRespuesta;
  }
}

interface ObsBanco {
  indexDateString: string;
  value: string;
  statusCode: string;
}

interface RespuestaGetSeries {
  Codigo: number;
  Descripcion: string;
  Series: {
    descripEsp: string | null;
    descripIng: string | null;
    seriesId: string | null;
    Obs: ObsBanco[] | null;
  };
}

// "DD-MM-YYYY" (formato de Banco Central) -> ISO 8601. Hay que parsearlo
// explicitamente, no es el formato ISO estandar.
function parseFechaBanco(indexDateString: string): string {
  const [dia, mes, anio] = indexDateString.split('-');
  return new Date(Date.UTC(Number(anio), Number(mes) - 1, Number(dia))).toISOString();
}

async function llamarGetSeries(
  codigoSerie: string,
  firstdate: string,
  lastdate: string,
): Promise<RespuestaGetSeries> {
  const user = process.env.BCENTRAL_USER;
  const pass = process.env.BCENTRAL_PASS;
  if (!user || !pass) {
    throw new BancoCentralApiError(
      'Faltan las variables de entorno BCENTRAL_USER/BCENTRAL_PASS',
      codigoSerie,
    );
  }

  const url = new URL(BASE_URL);
  url.searchParams.set('user', user);
  url.searchParams.set('pass', pass);
  url.searchParams.set('function', 'GetSeries');
  url.searchParams.set('timeseries', codigoSerie);
  url.searchParams.set('firstdate', firstdate);
  url.searchParams.set('lastdate', lastdate);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let buffer: ArrayBuffer;
  try {
    // `no-store`: el fetch nunca usa el Data Cache. El Banco Central responde
    // sus errores con HTTP 200 (Codigo distinto de 0, ver mas abajo), y el
    // Data Cache los guardaria como validos durante todo el TTL: con 7 dias
    // para anios cerrados, un error pasajero se serviria una semana. La
    // cache esta un nivel mas arriba, en getSerieHistorica, y solo guarda
    // resultados que ya pasaron todas las validaciones.
    const response = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    buffer = await response.arrayBuffer();
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new BancoCentralApiError(
        `Tiempo de espera agotado al consultar la serie ${codigoSerie}`,
        codigoSerie,
      );
    }
    throw new BancoCentralApiError(
      `Error de red al consultar la serie ${codigoSerie}: ${error instanceof Error ? error.message : String(error)}`,
      codigoSerie,
    );
  } finally {
    clearTimeout(timeoutId);
  }

  // La API declara "charset=ISO-8859-1" en el Content-Type. response.json()/
  // text() del Fetch API decodifican el body siempre como UTF-8 sin respetar
  // ese charset, lo que corrompe tildes/enie (ej. "dólar" -> mojibake). Hay
  // que decodificar manualmente los bytes crudos como Latin-1.
  const texto = new TextDecoder('iso-8859-1').decode(buffer);
  // Si el Banco Central responde HTML (pagina de error, mantencion) o un body
  // truncado, JSON.parse lanza un SyntaxError crudo: se convierte en
  // BancoCentralApiError para que quien llama lo trate como un fallo mas.
  let data: RespuestaGetSeries;
  try {
    data = JSON.parse(texto) as RespuestaGetSeries;
  } catch {
    throw new BancoCentralApiError(
      `La respuesta del Banco Central no es JSON valido para la serie ${codigoSerie}`,
      codigoSerie,
    );
  }

  // El HTTP status siempre es 200, incluso en error: el Banco Central señaliza
  // fallos solo en el body (Codigo distinto de 0), nunca con un status HTTP
  // de error.
  if (data.Codigo !== 0) {
    throw new BancoCentralApiError(
      `Banco Central respondio Codigo ${data.Codigo} (${data.Descripcion}) para la serie ${codigoSerie}`,
      codigoSerie,
      data.Codigo,
    );
  }

  return data;
}

function obsAPuntos(obs: ObsBanco[] | null): SerieHistoricaPunto[] {
  if (!obs) return [];
  return obs
    .filter((o) => o.statusCode === 'OK')
    .map((o) => ({ fecha: parseFechaBanco(o.indexDateString), valor: Number(o.value) }));
}

async function consultarSerieHistorica(
  codigo: IndicadorCodigo,
  firstdate: string,
  lastdate: string,
): Promise<SerieHistorica> {
  const meta = SERIES[codigo];
  const data = await llamarGetSeries(meta.codigoSerie, firstdate, lastdate);
  return {
    codigo,
    nombre: meta.nombre,
    unidad_medida: meta.unidadMedida,
    serie: obsAPuntos(data.Series.Obs),
  };
}

// TTL de una consulta: 7 dias si `lastdate` cae en un anio ya cerrado; si no,
// el de la frecuencia de la serie. Se exporta para que la ruta del historico
// use la misma ventana en su Cache-Control.
export function getTtlSerieHistorica(codigo: IndicadorCodigo, lastdate: string): number {
  const anioConsulta = Number(lastdate.slice(0, 4));
  if (anioConsulta < anioEnChile()) {
    return TTL_ANIO_CERRADO;
  }
  return SERIES[codigo].frecuencia === 'diaria' ? TTL_SERIE_DIARIA : TTL_SERIE_MENSUAL;
}

// Cachea el resultado con unstable_cache y no con el Data Cache del fetch:
// unstable_cache solo guarda lo que la funcion devuelve, asi que un error
// (Codigo distinto de 0, body invalido, timeout, red, credenciales) se
// propaga sin quedar guardado y la siguiente llamada vuelve a consultar.
// La clave es codigo + rango de fechas; las credenciales no forman parte de
// ella ni del valor guardado. Se eligio unstable_cache y no `use cache`
// porque `use cache` exige activar cacheComponents en toda la app.
//
// unstable_cache arma su clave con el texto de la funcion que recibe
// (cb.toString()) y la escribe entera en el log cuando falla una actualizacion
// en segundo plano. consultarSerieHistorica, ya minificada, incluye todo
// llamarGetSeries: mas de 1.500 caracteres por linea de log. Por eso recibe
// una funcion enlazada con bind: su toString() es siempre
// "function () { [native code] }", sin importar lo que haga el minificador
// (un envoltorio de una linea no basta: el minificador le mete el cuerpo de la
// funcion que llama). La version en CLAVE_CACHE_SERIE deja la clave estable:
// cambiarla solo para invalidar a proposito lo ya guardado (DBO-1392).
export const CLAVE_CACHE_SERIE = ['bcentral-serie-historica', 'v1'];

const consultarSerieCacheable = consultarSerieHistorica.bind(null);

export async function getSerieHistorica(
  codigo: IndicadorCodigo,
  firstdate: string,
  lastdate: string,
): Promise<SerieHistorica> {
  const cacheada = unstable_cache(consultarSerieCacheable, CLAVE_CACHE_SERIE, {
    revalidate: getTtlSerieHistorica(codigo, lastdate),
  });
  return cacheada(codigo, firstdate, lastdate);
}

// Fecha en formato YYYY-MM-DD (UTC), como la piden firstdate y lastdate de
// GetSeries. Para "hoy" usar hoyEnChileISO (lib/fecha-chile.ts), no esta
// funcion con new Date(): en UTC, desde las 21:00 de Chile ya es manana.
export function fechaISO(date: Date): string {
  return date.toISOString().slice(0, 10);
}

// Ultimo punto real disponible en la ventana pedida. NOTA: el Banco Central
// puede rellenar fechas mas alla de la ultima publicacion real repitiendo el
// ultimo valor conocido con statusCode "OK" en vez de omitirlas o marcarlas
// distinto (ver "Padding" en docs/banco-central.md) - esta funcion no intenta
// detectar ni corregir ese relleno, devuelve literalmente el ultimo punto
// cronologico con dato real. Cualquier logica mas fina para decidir que
// cuenta como "valor vigente" queda para quien construya el snapshot.
export async function getUltimoValor(
  codigo: IndicadorCodigo,
  options?: { diasHaciaAtras?: number },
): Promise<Indicador> {
  const dias = options?.diasHaciaAtras ?? 120;
  // La ventana termina hoy en Chile, no en UTC: la UF se publica por
  // adelantado, y desde las 21:00 de Chile (20:00 en invierno) el "hoy" UTC
  // ya es manana y entregaria la UF de manana como la de hoy (DBO-1415).
  const hoy = fechaEnChile(new Date());
  const desde = aISO({ ...hoy, dia: hoy.dia - dias });

  const serie = await getSerieHistorica(codigo, desde, aISO(hoy));
  const puntoOrdenado = [...serie.serie].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const ultimo = puntoOrdenado.at(-1);

  if (!ultimo) {
    throw new BancoCentralApiError(
      `Sin observaciones "OK" para ${codigo} en los ultimos ${dias} dias`,
      SERIES[codigo].codigoSerie,
    );
  }

  return {
    codigo,
    nombre: serie.nombre,
    unidad_medida: serie.unidad_medida,
    fecha: ultimo.fecha,
    valor: ultimo.valor,
  };
}

export function getCodigoSerieBancoCentral(codigo: IndicadorCodigo): string {
  return SERIES[codigo].codigoSerie;
}
