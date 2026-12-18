import {
  calcularRentabilidad,
  crearGraficoRentabilidad,
  demandaEstimada,
  precioConsumidorEstimado,
  DatosRentabilidad,
} from './simulador-rentabilidad';

const base: DatosRentabilidad = {
  precio: 1,
  precioConsumidor: 2,
  costoUnitario: 0.6,
  unidades: 100,
  elasticidad: 2,
  trasladoPvpPct: 100,
  costosFijos: 0,
};

const ganancia = (d: DatosRentabilidad, p: number) =>
  (p - d.costoUnitario) * demandaEstimada(d, p) - d.costosFijos;

describe('simulador de rentabilidad', () => {
  it('traslada al PVP el cambio porcentual del precio B2B', () => {
    expect(precioConsumidorEstimado(base, 1.1)).toBeCloseTo(2.2);
    expect(precioConsumidorEstimado({ ...base, trasladoPvpPct: 50 }, 1.1)).toBeCloseTo(2.1);
  });

  it('aplica una elasticidad constante sobre el PVP', () => {
    expect(demandaEstimada(base, 1)).toBeCloseTo(100);
    expect(demandaEstimada(base, 1.2)).toBeCloseTo(100 / 1.44);
    expect(demandaEstimada(base, 0.5)).toBeCloseTo(400);
  });

  it('calcula el precio óptimo con traslado completo: p* = e·c / (e − 1)', () => {
    const r = calcularRentabilidad(base)!;
    expect(r.precioOptimo).toBeCloseTo(1.2);
    expect(r.unidadesOptimas).toBeCloseTo(69.444, 2);
    expect(r.gananciaActual).toBeCloseTo(40);
    expect(r.gananciaOptima).toBeCloseTo(41.667, 2);
    expect(r.diferencia).toBeCloseTo(1.667, 2);
    expect(r.fueraDeRango).toBe(false);
  });

  it('devuelve el precio actual cuando ya es el óptimo', () => {
    expect(calcularRentabilidad({ ...base, costoUnitario: 0.5 })?.precioOptimo).toBeCloseTo(1);
  });

  it('considera un traslado parcial al PVP', () => {
    const d = { ...base, costoUnitario: 0.5, trasladoPvpPct: 50 };
    const r = calcularRentabilidad(d)!;
    expect(r.precioOptimo).toBeCloseTo(2);
    expect(r.unidadesOptimas).toBeCloseTo(100 / 2.25);
    expect(r.fueraDeRango).toBe(true);
  });

  it('el óptimo es un máximo de la curva de utilidad', () => {
    for (const d of [base, { ...base, trasladoPvpPct: 40, elasticidad: 3.5, costosFijos: 20 }]) {
      const p = calcularRentabilidad(d)!.precioOptimo!;
      expect(ganancia(d, p)).toBeGreaterThan(ganancia(d, p * 0.98));
      expect(ganancia(d, p)).toBeGreaterThan(ganancia(d, p * 1.02));
    }
  });

  it('calcula el punto de equilibrio al precio actual', () => {
    const r = calcularRentabilidad({
      precio: 2.5, precioConsumidor: 3.2, costoUnitario: 1.5,
      unidades: 200, elasticidad: 2, trasladoPvpPct: 100, costosFijos: 150,
    })!;
    expect(r.equilibrio).toBe(150);
    expect(r.gananciaActual).toBe(50);
  });

  it('no inventa un óptimo cuando el modelo no tiene máximo', () => {
    expect(calcularRentabilidad({ ...base, elasticidad: 1 })?.motivoSinOptimo).toBe('inelastica');
    expect(calcularRentabilidad({ ...base, elasticidad: 0.7 })?.precioOptimo).toBeNull();
    expect(calcularRentabilidad({ ...base, costoUnitario: 0 })?.motivoSinOptimo).toBe('sin-costo');
    expect(calcularRentabilidad({ ...base, precioConsumidor: 0 })?.motivoSinOptimo).toBe('sin-pvp');
    expect(calcularRentabilidad({ ...base, trasladoPvpPct: 0 })?.motivoSinOptimo).toBe('sin-traslado');
    expect(calcularRentabilidad({ ...base, elasticidad: 0 })?.motivoSinOptimo).toBe('sin-elasticidad');
    expect(calcularRentabilidad({ ...base, unidades: 0 })?.motivoSinOptimo).toBe('sin-demanda');
  });

  it('rechaza datos inválidos', () => {
    expect(calcularRentabilidad({ ...base, precio: -1 })).toBeNull();
    expect(calcularRentabilidad({ ...base, precio: 0 })).toBeNull();
    expect(calcularRentabilidad({ ...base, trasladoPvpPct: 150 })).toBeNull();
    expect(calcularRentabilidad({ ...base, costoUnitario: NaN })).toBeNull();
  });

  it('dibuja la curva incluyendo el precio actual y el óptimo', () => {
    const d = { ...base, unidades: 200, costosFijos: 30 };
    const g = crearGraficoRentabilidad(d, calcularRentabilidad(d))!;
    const otra = { ...d, unidades: 300 };
    const g2 = crearGraficoRentabilidad(otra, calcularRentabilidad(otra))!;

    expect(g.linea).not.toContain('NaN');
    expect(g.linea).not.toBe(g2.linea);
    expect(g.precioMin).toBeLessThanOrEqual(1);
    expect(g.precioMax).toBeGreaterThanOrEqual(1.2);
    expect(g.optimo).not.toBeNull();
    expect(g.optimo!.y).toBeLessThanOrEqual(g.actual.y);
    expect(g.marcasPrecio.map((marca) => marca.x)).toEqual([100, 232.5, 365, 497.5, 630]);
    expect(g.marcasGanancia[0].y).toBe(40);
    expect(g.marcasGanancia[g.marcasGanancia.length - 1].y).toBe(225);
  });

  it('no dibuja la curva sin demanda o sin PVP', () => {
    for (const d of [{ ...base, unidades: 0 }, { ...base, precioConsumidor: 0 }])
      expect(crearGraficoRentabilidad(d, calcularRentabilidad(d))).toBeNull();
  });
});
