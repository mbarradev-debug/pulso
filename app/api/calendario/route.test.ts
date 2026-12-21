import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/calendario/route';
import type { Hito } from '@/types/calendario';

function llamar(query = '') {
  return GET(new NextRequest(`http://localhost:3000/api/calendario${query}`));
}

describe('GET /api/calendario', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('con desde=2027-01-01 devuelve todos los hitos de 2027, ordenados, con la forma del contrato', async () => {
    const response = await llamar('?desde=2027-01-01');

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toMatch(/^application\/json/);
    expect(response.headers.get('cache-control')).toBe(
      'public, s-maxage=86400, stale-while-revalidate=86400',
    );
    const hitos = (await response.json()) as Hito[];
    expect(hitos).toHaveLength(16);
    for (const h of hitos) {
      expect(Object.keys(h).sort()).toEqual(['fecha', 'fuente', 'tipo', 'titulo']);
    }
    const fechas = hitos.map((h) => h.fecha);
    expect(fechas).toEqual([...fechas].sort());
    expect(hitos[0]).toEqual({
      fecha: '2027-01-26T00:00:00.000Z',
      tipo: 'rpm',
      titulo: 'Reunión de Política Monetaria (25 y 26 de enero)',
      fuente:
        'https://www.bcentral.cl/en/web/banco-central/news-and-publications/press/monetary-and-financial-policy-calendar',
    });
  });

  it('filtra por desde, inclusive', async () => {
    const hitos = (await (await llamar('?desde=2027-12-14')).json()) as Hito[];

    expect(hitos.map((h) => [h.fecha.slice(0, 10), h.tipo])).toEqual([
      ['2027-12-14', 'rpm'],
      ['2027-12-15', 'ipom'],
    ]);
  });

  it('sin desde usa el dia de hoy en Chile, no en UTC', async () => {
    // 22:30 del 14 de diciembre en Santiago = 01:30 del 15 en UTC: la RPM del
    // 14 todavia cuenta.
    vi.setSystemTime(new Date('2027-12-15T01:30:00Z'));

    const hitos = (await (await llamar()).json()) as Hito[];

    expect(hitos.map((h) => h.fecha.slice(0, 10))).toEqual(['2027-12-14', '2027-12-15']);
  });

  it('despues del ultimo hito devuelve una lista vacia', async () => {
    expect(await (await llamar('?desde=2028-01-01')).json()).toEqual([]);
  });

  it.each(['2027-1-1', '2027-02-30', 'manana', ''])(
    'responde 400 con no-store para desde=%s',
    async (desde) => {
      const response = await llamar(`?desde=${desde}`);

      expect(response.status).toBe(400);
      expect(response.headers.get('cache-control')).toBe('no-store');
      const body = (await response.json()) as { error: string };
      expect(Object.keys(body)).toEqual(['error']);
      expect(body.error).toContain('desde invalido');
    },
  );

  it('no llama a ningun servicio externo', async () => {
    await llamar('?desde=2027-01-01');

    expect(fetch).not.toHaveBeenCalled();
  });
});
