import { NextResponse } from 'next/server';
import { TTL_SERIE_DIARIA } from '@/lib/bcentral-client';
import { obtenerSnapshot } from '@/lib/indicadores-snapshot';

// Ruta dinamica: sin `dynamic = 'force-static'` ni `revalidate`. Como ruta
// estatica, un build que no llegaba al Banco Central (por ejemplo sin
// credenciales) respondia 502 al prerenderizar y Next la dejaba con
// `revalidate: 0` para todo ese deploy. Ahora:
// - cada serie se guarda con unstable_cache en lib/bcentral-client.ts, con
//   su TTL, asi que armar el snapshot casi nunca llama al Banco Central;
// - las respuestas 200 se guardan en el CDN por el TTL de la serie mas
//   frecuente (1 h), y los 502 llevan `no-store`.
const CACHE_CONTROL_OK = `public, s-maxage=${TTL_SERIE_DIARIA}, stale-while-revalidate=${TTL_SERIE_DIARIA}`;

export async function GET() {
  const snapshot = await obtenerSnapshot();

  if (!snapshot) {
    return NextResponse.json(
      { error: 'No se pudo obtener ningun indicador desde el Banco Central' },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  return NextResponse.json(snapshot, {
    status: 200,
    headers: { 'Cache-Control': CACHE_CONTROL_OK },
  });
}
