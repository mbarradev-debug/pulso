import { NextResponse, type NextRequest } from 'next/server';
import { CALENDARIO_HITOS } from '@/data/calendario-hitos';
import { fechaEnChile } from '@/lib/uf-proximos';
import type { Hito } from '@/types/calendario';

// Ruta dinamica, como el resto de la API: sin `force-static` ni `revalidate`
// (depende de `desde` y, sin el, del dia en Chile). Los datos son un archivo
// del repo, asi que no hay llamada externa que cachear en el servidor; el 200
// se guarda en el CDN un dia y los 400 llevan `no-store`.
const TTL_CALENDARIO = 86400; // 1 dia
const CACHE_CONTROL_OK = `public, s-maxage=${TTL_CALENDARIO}, stale-while-revalidate=${TTL_CALENDARIO}`;

function esFechaValida(valor: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const fecha = new Date(`${valor}T00:00:00.000Z`);
  // Descarta fechas que Date normaliza, como 2027-02-30.
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().startsWith(valor);
}

function hoyEnChile(): string {
  const { anio, mes, dia } = fechaEnChile(new Date());
  return `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

export async function GET(request: NextRequest) {
  const desdeParam = request.nextUrl.searchParams.get('desde');

  if (desdeParam !== null && !esFechaValida(desdeParam)) {
    return NextResponse.json(
      { error: `desde invalido: ${desdeParam}. Debe ser una fecha YYYY-MM-DD` },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const desde = `${desdeParam ?? hoyEnChile()}T00:00:00.000Z`;
  const hitos: Hito[] = CALENDARIO_HITOS.filter((h) => h.fecha >= desde).sort((a, b) =>
    a.fecha.localeCompare(b.fecha),
  );

  return NextResponse.json(hitos, {
    status: 200,
    headers: { 'Cache-Control': CACHE_CONTROL_OK },
  });
}
