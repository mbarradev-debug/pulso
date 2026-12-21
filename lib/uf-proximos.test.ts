import { describe, expect, it } from 'vitest';
import { fechaEnChile, ventanaUf } from '@/lib/uf-proximos';

// Instantes a mediodia en Chile (15:00 UTC en horario de verano, UTC-3) salvo
// donde el test mira justamente el borde de medianoche.
describe('fechaEnChile', () => {
  it('cuenta el dia en Chile y no en UTC', () => {
    // 22:30 del 9 de enero en Santiago = 01:30 del 10 de enero en UTC.
    expect(fechaEnChile(new Date('2027-01-10T01:30:00Z'))).toEqual({
      anio: 2027,
      mes: 1,
      dia: 9,
    });
  });
});

describe('ventanaUf', () => {
  it('del 10 a fin de mes pide hasta el 9 del mes siguiente, todo seguro', () => {
    expect(ventanaUf(new Date('2027-03-10T15:00:00Z'))).toEqual({
      firstdate: '2027-03-11',
      lastdate: '2027-04-09',
      desde: '2027-03-11',
      seguroHasta: '2027-04-09',
      tablaNueva: null,
    });
  });

  it('del 1 al 8 es seguro hasta el 9 del mes, y pide tambien la tabla nueva', () => {
    expect(ventanaUf(new Date('2027-03-05T15:00:00Z'))).toEqual({
      firstdate: '2027-03-06',
      lastdate: '2027-04-09',
      desde: '2027-03-06',
      seguroHasta: '2027-03-09',
      tablaNueva: { ultimoDiaVigente: '2027-03-09', primerDia: '2027-03-10' },
    });
  });

  it('el dia 9 pide desde el 9 para poder comparar con el 10', () => {
    expect(ventanaUf(new Date('2027-03-09T15:00:00Z'))).toEqual({
      firstdate: '2027-03-09',
      lastdate: '2027-04-09',
      desde: '2027-03-10',
      seguroHasta: '2027-03-09',
      tablaNueva: { ultimoDiaVigente: '2027-03-09', primerDia: '2027-03-10' },
    });
  });

  it('a fin de mes, desde es el dia 1 del mes siguiente', () => {
    const ventana = ventanaUf(new Date('2027-04-30T15:00:00Z'));
    expect(ventana.desde).toBe('2027-05-01');
    expect(ventana.lastdate).toBe('2027-05-09');
  });

  it('en diciembre cruza al anio siguiente', () => {
    const ventana = ventanaUf(new Date('2026-12-20T15:00:00Z'));
    expect(ventana.desde).toBe('2026-12-21');
    expect(ventana.lastdate).toBe('2027-01-09');
  });

  it('a las 22:30 del dia 9 en Chile todavia es el dia 9, aunque en UTC sea el 10', () => {
    expect(ventanaUf(new Date('2027-01-10T01:30:00Z')).desde).toBe('2027-01-10');
  });
});
