import { NextResponse } from 'next/server';
import { BancoCentralApiError, TTL_SERIE_DIARIA } from '@/lib/bcentral-client';
import { getUfProximos } from '@/lib/uf-proximos';

// Ruta dinamica, como las de /api/indicadores: sin `force-static` ni
// `revalidate`. La serie se guarda con unstable_cache en getSerieHistorica
// (TTL de serie diaria) y el 200 se guarda en el CDN por ese mismo TTL. Los
// valores nuevos aparecen el dia 10 de cada mes; con una ventana de 1 h, el
// cambio de mes y el de dia se reflejan a mas tardar en ~2 h. Los 502 llevan
// `no-store`.
const CACHE_CONTROL_OK = `public, s-maxage=${TTL_SERIE_DIARIA}, stale-while-revalidate=${TTL_SERIE_DIARIA}`;
const MENSAJE_ERROR_502 = 'No se pudo obtener la UF desde el Banco Central';

export async function GET() {
  try {
    const proximos = await getUfProximos();
    return NextResponse.json(proximos, {
      status: 200,
      headers: { 'Cache-Control': CACHE_CONTROL_OK },
    });
  } catch (error) {
    // Igual que en el historico: el detalle solo va al log del servidor, sin
    // la URL de la peticion (lleva user y pass en el query string).
    if (error instanceof BancoCentralApiError) {
      console.error(
        `Banco Central fallo para la UF futura (serie ${error.codigoSerie}, Codigo ${error.codigoRespuesta ?? 'N/A'}): ${error.message}`,
      );
    } else {
      console.error('Error inesperado obteniendo la UF futura:', error);
    }
    return NextResponse.json(
      { error: MENSAJE_ERROR_502 },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
