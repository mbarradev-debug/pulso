import { describe, expect, it } from 'vitest';
import { formatUSD, formatValorPorUnidad } from '@/lib/format';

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
