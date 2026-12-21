import { describe, expect, it } from 'vitest';
import { CALENDARIO_HITOS } from '@/data/calendario-hitos';
import { HITO_TIPOS } from '@/types/calendario';

// Las fechas se copian de las fuentes oficiales; este test fija las de 2027
// para que un error al editar el archivo no pase en silencio.
const ESPERADAS_2027: Record<string, string[]> = {
  rpm: [
    '2027-01-26',
    '2027-03-30',
    '2027-04-27',
    '2027-06-15',
    '2027-07-27',
    '2027-08-31',
    '2027-10-26',
    '2027-12-14',
  ],
  ipom: ['2027-03-31', '2027-06-16', '2027-09-01', '2027-12-15'],
  rpf: ['2027-05-18', '2027-11-16'],
  ief: ['2027-05-19', '2027-11-17'],
};

describe('CALENDARIO_HITOS', () => {
  it('tiene las fechas oficiales 2027 del Banco Central, por tipo', () => {
    for (const [tipo, fechas] of Object.entries(ESPERADAS_2027)) {
      const reales = CALENDARIO_HITOS.filter((h) => h.tipo === tipo).map((h) =>
        h.fecha.slice(0, 10),
      );
      expect(reales, tipo).toEqual(fechas);
    }
  });

  it('todavia no tiene hitos de IPC (pendiente del calendario 2027 del INE)', () => {
    expect(CALENDARIO_HITOS.some((h) => h.tipo === 'ipc')).toBe(false);
  });

  it('cada hito es valido: fecha a medianoche UTC, tipo conocido, titulo y fuente https', () => {
    for (const h of CALENDARIO_HITOS) {
      expect(h.fecha).toMatch(/^\d{4}-\d{2}-\d{2}T00:00:00\.000Z$/);
      expect(new Date(h.fecha).toISOString()).toBe(h.fecha);
      expect(HITO_TIPOS).toContain(h.tipo);
      expect(h.titulo.length).toBeGreaterThan(0);
      expect(new URL(h.fuente).protocol).toBe('https:');
    }
  });

  it('esta ordenado por fecha y sin hitos repetidos', () => {
    const claves = CALENDARIO_HITOS.map((h) => `${h.fecha}|${h.tipo}`);
    expect(claves).toEqual([...claves].sort());
    expect(new Set(claves).size).toBe(claves.length);
  });
});
