import {
  calcularRentabilidad,
  cambioUnidadesPct,
  CAMBIOS_ESCENARIO,
  simularCambio,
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

  it('compara escenarios de precio y marca el de mayor utilidad', () => {
    const r = calcularRentabilidad(base)!;
    expect(r.gananciaActual).toBeCloseTo(40);
    expect(r.escenarios.map((e) => e.cambioPct)).toEqual(CAMBIOS_ESCENARIO);
    const hoy = r.escenarios.find((e) => e.cambioPct === 0)!;
    expect(hoy.utilidad).toBeCloseTo(40);
    expect(hoy.diferencia).toBeCloseTo(0);
    const sube20 = r.escenarios.find((e) => e.cambioPct === 20)!;
    expect(sube20.precio).toBeCloseTo(1.2);
    expect(sube20.pvp).toBeCloseTo(2.4);
    expect(sube20.unidades).toBeCloseTo(69.444, 2);
    expect(sube20.diferencia).toBeCloseTo(1.667, 2);
    expect(r.mejor).toBe(sube20);
    for (const e of r.escenarios) expect(e.utilidad).toBeCloseTo(ganancia(base, e.precio));
  });

  it('se queda con el precio actual cuando ya es el mejor', () => {
    expect(calcularRentabilidad({ ...base, costoUnitario: 0.5 })?.mejor?.cambioPct).toBe(0);
  });

  it('considera un traslado parcial al PVP', () => {
    const e = simularCambio({ ...base, trasladoPvpPct: 50 }, 10);
    expect(e.pvp).toBeCloseTo(2.1);
    expect(e.unidades).toBeCloseTo(100 / 1.05 ** 2);
  });

  it('describe la sensibilidad en lenguaje simple', () => {
    expect(cambioUnidadesPct(2)).toBeCloseTo(-17.36, 1);
    expect(cambioUnidadesPct(0)).toBe(0);
  });

  it('calcula el punto de equilibrio al precio actual', () => {
    const r = calcularRentabilidad({
      precio: 2.5, precioConsumidor: 3.2, costoUnitario: 1.5,
      unidades: 200, elasticidad: 2, trasladoPvpPct: 100, costosFijos: 150,
    })!;
    expect(r.equilibrio).toBe(150);
    expect(r.gananciaActual).toBe(50);
  });

  it('no predice otros precios si falta un dato clave', () => {
    expect(calcularRentabilidad({ ...base, costoUnitario: 0 })?.motivoSinPrediccion).toBe('sin-costo');
    expect(calcularRentabilidad({ ...base, precioConsumidor: 0 })?.motivoSinPrediccion).toBe('sin-pvp');
    expect(calcularRentabilidad({ ...base, unidades: 0 })?.motivoSinPrediccion).toBe('sin-demanda');
    expect(calcularRentabilidad({ ...base, costoUnitario: 0 })?.escenarios).toEqual([]);
    expect(calcularRentabilidad({ ...base, costoUnitario: 0 })?.mejor).toBeNull();
  });

  it('rechaza datos inválidos', () => {
    expect(calcularRentabilidad({ ...base, precio: -1 })).toBeNull();
    expect(calcularRentabilidad({ ...base, precio: 0 })).toBeNull();
    expect(calcularRentabilidad({ ...base, trasladoPvpPct: 150 })).toBeNull();
    expect(calcularRentabilidad({ ...base, costoUnitario: NaN })).toBeNull();
  });

  it('dibuja la curva dentro de ±30% con el precio actual y el de prueba', () => {
    const d = { ...base, unidades: 200, costosFijos: 30 };
    const g = crearGraficoRentabilidad(d, calcularRentabilidad(d), 10)!;
    const otra = { ...d, unidades: 300 };
    const g2 = crearGraficoRentabilidad(otra, calcularRentabilidad(otra))!;

    expect(g.linea).not.toContain('NaN');
    expect(g.linea).not.toBe(g2.linea);
    expect(g.precioMin).toBeCloseTo(0.7);
    expect(g.precioMax).toBeCloseTo(1.3);
    expect(g.actual.x).toBeCloseTo(365);
    expect(g.prueba.x).toBeGreaterThan(g.actual.x);
    expect(g2.prueba.x).toBeCloseTo(g2.actual.x);
    expect(g2.prueba.y).toBeCloseTo(g2.actual.y);
    expect(g.marcasPrecio.map((marca) => Math.round(marca.x * 10) / 10)).toEqual([100, 232.5, 365, 497.5, 630]);
    expect(g.marcasGanancia[0].y).toBe(40);
    expect(g.marcasGanancia[g.marcasGanancia.length - 1].y).toBe(225);
  });

  it('no dibuja la curva sin demanda, sin PVP o sin costo', () => {
    for (const d of [{ ...base, unidades: 0 }, { ...base, precioConsumidor: 0 }, { ...base, costoUnitario: 0 }])
      expect(crearGraficoRentabilidad(d, calcularRentabilidad(d))).toBeNull();
  });
});
