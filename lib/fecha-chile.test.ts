import { describe, expect, it } from 'vitest';
import { aISO, anioEnChile, fechaEnChile, hoyEnChileISO } from '@/lib/fecha-chile';

// En diciembre y enero Chile esta en horario de verano (UTC-3); en julio, en
// horario de invierno (UTC-4).
describe('fecha-chile', () => {
  it('a las 22:30 de Chile hoy sigue siendo hoy, aunque en UTC ya sea manana', () => {
    // 22:30 del 11 de diciembre en Santiago = 01:30 del 12 en UTC.
    expect(hoyEnChileISO(new Date('2026-12-12T01:30:00Z'))).toBe('2026-12-11');
  });

  it('en invierno el dia cambia en UTC desde las 20:00 de Chile', () => {
    // 20:30 del 15 de julio en Santiago = 00:30 del 16 en UTC.
    expect(hoyEnChileISO(new Date('2026-07-16T00:30:00Z'))).toBe('2026-07-15');
  });

  it('el 31 de diciembre a las 23:00 de Chile el anio en curso sigue siendo el que termina', () => {
    expect(anioEnChile(new Date('2027-01-01T02:00:00Z'))).toBe(2026);
  });

  it('pasada la medianoche de Chile cambia el dia', () => {
    expect(fechaEnChile(new Date('2026-12-12T03:30:00Z'))).toEqual({
      anio: 2026,
      mes: 12,
      dia: 12,
    });
  });

  it('aISO normaliza desbordes para sumar y restar dias', () => {
    expect(aISO({ anio: 2026, mes: 12, dia: 32 })).toBe('2027-01-01');
    expect(aISO({ anio: 2026, mes: 3, dia: 0 })).toBe('2026-02-28');
    expect(aISO({ anio: 2026, mes: 12, dia: 11 - 120 })).toBe('2026-08-13');
  });
});
