import { describe, expect, it } from 'vitest';
import {
  formatFecha,
  formatFechaDato,
  formatFechaDatoCorta,
  formatUSD,
  formatValorPorUnidad,
} from '@/lib/format';

describe('formatUSD', () => {
  it('usa el simbolo US$ y 2 decimales en es-CL', () => {
    expect(formatUSD(5.5832)).toBe('US$5,58');
    expect(formatUSD(1234.5)).toBe('US$1.234,50');
  });
});

describe('formatValorPorUnidad', () => {
  it("formatea 'Dolar' en dolares con decimales (libra de cobre)", () => {
    expect(formatValorPorUnidad(5.5832, 'Dolar')).toBe('US$5,58');
  });

  it("formatea 'Pesos' y una unidad desconocida como CLP sin decimales", () => {
    expect(formatValorPorUnidad(946.24, 'Pesos')).toBe('$946');
    expect(formatValorPorUnidad(946.24)).toBe('$946');
  });

  it("formatea 'Porcentaje' con signo y 2 decimales", () => {
    expect(formatValorPorUnidad(-0.2, 'Porcentaje')).toBe('-0,20%');
  });
});

// vitest.config.ts fija TZ=America/Santiago, la zona de los usuarios.
describe('fechas', () => {
  it('corre con la zona horaria de Chile', () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe('America/Santiago');
  });

  it('formatFechaDato muestra el dia que publica el Banco Central, no el anterior', () => {
    // IPC de noviembre: la API lo entrega como medianoche UTC del 1 de noviembre.
    expect(formatFechaDato('2026-11-01T00:00:00.000Z')).toBe('1 de noviembre de 2026');
    expect(formatFechaDato('2026-01-01T00:00:00.000Z')).toBe('1 de enero de 2026');
  });

  it('formatFechaDatoCorta da la etiqueta del eje del mismo dia', () => {
    expect(formatFechaDatoCorta('2026-12-11T00:00:00.000Z')).toBe('11/12');
    // Sin el arreglo, en Chile daria '31/10'. (ICU de es-CL no rellena el dia 1.)
    expect(formatFechaDatoCorta('2026-11-01T00:00:00.000Z')).toBe('1/11');
  });

  it('formatFecha sigue mostrando un instante en la hora de Chile', () => {
    // 02:00 UTC del 12 de diciembre son las 23:00 del 11 en Chile (UTC-3).
    expect(formatFecha('2026-12-12T02:00:00.000Z')).toBe('11 de diciembre de 2026');
  });
});
