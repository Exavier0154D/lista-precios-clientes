import { calcularRentabilidad, crearGraficoRentabilidad, demandaEstimada, precioConsumidorEstimado } from './simulador-rentabilidad';

describe('simulador de rentabilidad', () => {
  it('aplica la elasticidad al PVP del consumidor y el cambio B2B al ingreso del fabricante', () => {
    const datos = { precio: 1, precioConsumidor: 2, costoUnitario: 0.5,
      unidades: 100, elasticidad: 1, trasladoPvpPct: 100, costosFijos: 0 };
    expect(precioConsumidorEstimado(datos, 1.1)).toBeCloseTo(2.1);
    expect(demandaEstimada(datos, 1.1)).toBeCloseTo(95);
    expect(calcularRentabilidad(datos)?.precioOptimo).toBeCloseTo(1.75);
    expect(calcularRentabilidad(datos)?.gananciaOptima).toBeCloseTo(78.125);
    expect(calcularRentabilidad({ ...datos, precioConsumidor: 1 })?.precioOptimo).toBeCloseTo(1.25);
  });
  it('reproduce el ejemplo ilustrativo de venta de jugos', () => {
    expect(
      calcularRentabilidad({
        precio: 2.5,
        precioConsumidor: 2,
        costoUnitario: 1.5,
        unidades: 200,
        elasticidad: 1,
        trasladoPvpPct: 100,
        costosFijos: 150,
      }),
    ).toEqual({
      equilibrio: 150,
      precioOptimo: 3,
      unidadesOptimas: 150,
      gananciaActual: 50,
      gananciaOptima: 75,
      diferencia: 25,
    });
  });

  it('calcula el resultado base sin inventar un precio óptimo cuando falta la demanda', () => {
    const datos = {
      precio: 80,
      precioConsumidor: 0,
      costoUnitario: 50,
      unidades: 200,
      elasticidad: 1,
      trasladoPvpPct: 100,
      costosFijos: 4500,
    };
    expect(calcularRentabilidad(datos)).toEqual({
      equilibrio: 150,
      precioOptimo: null,
      unidadesOptimas: null,
      gananciaActual: 1500,
      gananciaOptima: null,
      diferencia: null,
    });
    expect(crearGraficoRentabilidad(datos, calcularRentabilidad(datos))).toBeNull();
  });

  it('rechaza datos inválidos y evita sugerir un precio sin margen y demanda', () => {
    expect(calcularRentabilidad({
      precio: -1,
      precioConsumidor: 2,
      costoUnitario: 50,
      unidades: 200,
      elasticidad: 1,
      trasladoPvpPct: 100,
      costosFijos: 4500,
    })).toBeNull();
    expect(
      calcularRentabilidad({
        precio: 10,
        precioConsumidor: 2,
        costoUnitario: 30,
        unidades: 10,
        elasticidad: 1,
        trasladoPvpPct: 100,
        costosFijos: 100,
      })?.precioOptimo,
    ).toBeNull();
  });

  it('actualiza la curva y la comparación al cambiar los jugos vendidos', () => {
    const datos = {
      precio: 2.5,
      precioConsumidor: 2,
      costoUnitario: 1.5,
      unidades: 200,
      elasticidad: 1,
      trasladoPvpPct: 100,
      costosFijos: 150,
    };
    const actual = crearGraficoRentabilidad(datos, calcularRentabilidad(datos));
    const masVentas = { ...datos, unidades: 300 };
    const actualizado = crearGraficoRentabilidad(masVentas, calcularRentabilidad(masVentas));

    expect(actual?.volumenOptimoPct).toBe(75);
    expect(actual?.marcasPrecio.map((marca) => marca.x)).toEqual([100, 232.5, 365, 497.5, 630]);
    expect(actual?.marcasGanancia[0].y).toBe(40);
    expect(actual?.marcasGanancia[4].y).toBe(225);
    expect(actual?.marcasGanancia.map((marca) => marca.valor)).toEqual([100, 0, -100, -200, -300]);
    expect(actual?.linea).not.toBe(actualizado?.linea);
    expect(actualizado?.linea).not.toContain('NaN');
  });

  it('identifica el precio donde la curva se aplana porque no hay ventas', () => {
    const datos = {
      precio: 2.5,
      precioConsumidor: 2,
      costoUnitario: 1.5,
      unidades: 0,
      elasticidad: 1,
      trasladoPvpPct: 100,
      costosFijos: 150,
    };
    const grafico = crearGraficoRentabilidad(datos, calcularRentabilidad(datos));
    expect(grafico).toBeNull();
  });
});
