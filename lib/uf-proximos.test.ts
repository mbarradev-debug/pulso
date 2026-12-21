import { describe, expect, it } from 'vitest';
import { fechaEnChile, rangoUfPublicada } from '@/lib/uf-proximos';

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

describe('rangoUfPublicada', () => {
  it('entre el dia 1 y el 8 llega hasta el 9 del mes en curso', () => {
    expect(rangoUfPublicada(new Date('2027-03-05T15:00:00Z'))).toEqual({
      desde: '2027-03-06',
      hasta: '2027-03-09',
    });
  });

  it('el dia 8 queda solo el 9', () => {
    expect(rangoUfPublicada(new Date('2027-03-08T15:00:00Z'))).toEqual({
      desde: '2027-03-09',
      hasta: '2027-03-09',
    });
  });

  it('el dia 9 no hay dias futuros seguros', () => {
    expect(rangoUfPublicada(new Date('2027-03-09T15:00:00Z'))).toBeNull();
  });

  it('el dia 10 se agrega el mes nuevo, hasta el 9 del mes siguiente', () => {
    expect(rangoUfPublicada(new Date('2027-03-10T15:00:00Z'))).toEqual({
      desde: '2027-03-11',
      hasta: '2027-04-09',
    });
  });

  it('a fin de mes, desde es el dia 1 del mes siguiente', () => {
    expect(rangoUfPublicada(new Date('2027-04-30T15:00:00Z'))).toEqual({
      desde: '2027-05-01',
      hasta: '2027-05-09',
    });
  });

  it('en diciembre cruza al anio siguiente', () => {
    expect(rangoUfPublicada(new Date('2026-12-20T15:00:00Z'))).toEqual({
      desde: '2026-12-21',
      hasta: '2027-01-09',
    });
  });

  it('a las 22:30 del dia 9 en Chile todavia es el dia 9, aunque en UTC sea el 10', () => {
    expect(rangoUfPublicada(new Date('2027-01-10T01:30:00Z'))).toBeNull();
  });
});
