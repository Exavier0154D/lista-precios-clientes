import { calcularRentabilidad, crearGraficoRentabilidad } from './simulador-rentabilidad';

describe('simulador de rentabilidad', () => {
  it('reproduce el ejemplo ilustrativo de venta de jugos', () => {
    expect(
      calcularRentabilidad({
        precio: 2.5,
        costoUnitario: 1.5,
        unidades: 200,
        cambioDemanda: 100,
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

  it('rechaza datos inválidos y evita sugerir un precio sin margen y demanda', () => {
    expect(
      calcularRentabilidad({
        precio: 80,
        costoUnitario: 50,
        unidades: 200,
        cambioDemanda: 0,
        costosFijos: 4500,
      }),
    ).toBeNull();
    expect(
      calcularRentabilidad({
        precio: 10,
        costoUnitario: 30,
        unidades: 10,
        cambioDemanda: 10,
        costosFijos: 100,
      })?.precioOptimo,
    ).toBeNull();
  });

  it('actualiza la curva y la comparación al cambiar los jugos vendidos', () => {
    const datos = {
      precio: 2.5,
      costoUnitario: 1.5,
      unidades: 200,
      cambioDemanda: 100,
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
      costoUnitario: 1.5,
      unidades: 0,
      cambioDemanda: 100,
      costosFijos: 150,
    };
    const grafico = crearGraficoRentabilidad(datos, calcularRentabilidad(datos));
    expect(grafico?.precioSinDemanda).toBe(2.5);
    expect(grafico?.precioMax).toBeGreaterThan(2.5);
  });
});
