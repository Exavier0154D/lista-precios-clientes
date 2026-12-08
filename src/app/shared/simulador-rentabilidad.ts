export interface DatosRentabilidad {
  precio: number;
  precioConsumidor: number;
  costoUnitario: number;
  unidades: number;
  elasticidad: number;
  trasladoPvpPct: number;
  costosFijos: number;
}

export interface ResultadoRentabilidad {
  equilibrio: number | null;
  precioOptimo: number | null;
  unidadesOptimas: number | null;
  gananciaActual: number;
  gananciaOptima: number | null;
  diferencia: number | null;
}

export interface GraficoRentabilidad {
  linea: string;
  actual: { x: number; y: number };
  optimo: { x: number; y: number } | null;
  ceroY: number;
  marcasPrecio: { valor: number; x: number }[];
  marcasGanancia: { valor: number; y: number }[];
  precioSinDemanda: number;
  precioMin: number;
  precioMax: number;
  gananciaMin: number;
  gananciaMax: number;
  volumenActualPct: number;
  volumenOptimoPct: number | null;
}

export function calcularRentabilidad(d: DatosRentabilidad): ResultadoRentabilidad | null {
  if (
    Object.values(d).some((valor) => !Number.isFinite(valor) || valor < 0) ||
    d.precio <= 0
  )
    return null;

  const margen = d.precio - d.costoUnitario;
  const gananciaActual = margen * d.unidades - d.costosFijos;
  const equilibrio = margen > 0 ? Math.ceil(d.costosFijos / margen) : null;
  if (d.precioConsumidor === 0 || d.elasticidad === 0 || d.trasladoPvpPct === 0) {
    return {
      equilibrio,
      precioOptimo: null,
      unidadesOptimas: null,
      gananciaActual,
      gananciaOptima: null,
      diferencia: null,
    };
  }
  const pendienteDemanda = d.unidades * d.elasticidad * (d.trasladoPvpPct / 100) / d.precioConsumidor;
  if (pendienteDemanda === 0) return { equilibrio, precioOptimo: null, unidadesOptimas: null, gananciaActual, gananciaOptima: null, diferencia: null };
  const precioSinDemanda = d.precio + d.unidades / pendienteDemanda;

  // Si el costo supera el precio al que la demanda llega a cero, no hay venta rentable.
  if (d.costoUnitario >= precioSinDemanda) {
    return {
      equilibrio,
      precioOptimo: null,
      unidadesOptimas: null,
      gananciaActual,
      gananciaOptima: null,
      diferencia: null,
    };
  }

  const precioOptimo = Math.max(0, d.precio - d.precioConsumidor / (d.trasladoPvpPct / 100), (precioSinDemanda + d.costoUnitario) / 2);
  const unidadesOptimas = demandaEstimada(d, precioOptimo);
  const gananciaOptima = (precioOptimo - d.costoUnitario) * unidadesOptimas - d.costosFijos;
  return {
    equilibrio,
    precioOptimo,
    unidadesOptimas,
    gananciaActual,
    gananciaOptima,
    diferencia: gananciaOptima - gananciaActual,
  };
}

export function precioConsumidorEstimado(d: DatosRentabilidad, precio: number): number {
  return Math.max(0, d.precioConsumidor + (d.trasladoPvpPct / 100) * (precio - d.precio));
}

export function demandaEstimada(d: DatosRentabilidad, precio: number): number {
  if (d.precioConsumidor <= 0) return d.unidades;
  const cambioRelativo = (precioConsumidorEstimado(d, precio) - d.precioConsumidor) / d.precioConsumidor;
  return Math.max(0, d.unidades * (1 - d.elasticidad * cambioRelativo));
}

export function crearGraficoRentabilidad(
  d: DatosRentabilidad,
  r: ResultadoRentabilidad | null,
): GraficoRentabilidad | null {
  if (!r || d.precioConsumidor <= 0 || d.elasticidad <= 0 || d.trasladoPvpPct <= 0 || d.unidades <= 0) return null;

  const amplitud = Math.max(0.5, d.precio * 0.5);
  const precioMin = Math.max(0, Math.min(d.precio - amplitud, r.precioOptimo ?? d.precio));
  const precioMax = Math.max(d.precio + amplitud, (r.precioOptimo ?? d.precio) + 0.1);
  const gananciaEn = (precio: number) =>
    (precio - d.costoUnitario) * demandaEstimada(d, precio) -
    d.costosFijos;
  const muestras = Array.from({ length: 61 }, (_, i) =>
    gananciaEn(precioMin + ((precioMax - precioMin) * i) / 60),
  );
  if (!Number.isFinite(precioMax) || muestras.some((valor) => !Number.isFinite(valor))) return null;

  const minimo = Math.min(0, r.gananciaActual, r.gananciaOptima ?? 0, ...muestras);
  const maximo = Math.max(0, r.gananciaActual, r.gananciaOptima ?? 0, ...muestras);
  const pasoAproximado = Math.max((maximo - minimo) / 4, 0.01);
  const escala = 10 ** Math.floor(Math.log10(pasoAproximado));
  const proporcion = pasoAproximado / escala;
  const paso = (proporcion <= 1 ? 1 : proporcion <= 2 ? 2 : proporcion <= 5 ? 5 : 10) * escala;
  let gananciaMin = Math.floor(minimo / paso) * paso;
  let gananciaMax = Math.ceil(maximo / paso) * paso;
  if (gananciaMin === gananciaMax) {
    gananciaMin -= paso;
    gananciaMax += paso;
  }
  const x = (precio: number) => 100 + ((precio - precioMin) / (precioMax - precioMin)) * 530;
  const y = (ganancia: number) =>
    225 - ((ganancia - gananciaMin) / (gananciaMax - gananciaMin)) * 185;
  const volumenMax = Math.max(1, d.unidades, r.unidadesOptimas ?? 0);

  return {
    linea: muestras
      .map(
        (ganancia, i) =>
          `${x(precioMin + ((precioMax - precioMin) * i) / 60).toFixed(1)},${y(ganancia).toFixed(1)}`,
      )
      .join(' '),
    actual: { x: x(d.precio), y: y(r.gananciaActual) },
    optimo:
      r.precioOptimo !== null && r.gananciaOptima !== null
        ? { x: x(r.precioOptimo), y: y(r.gananciaOptima) }
        : null,
    ceroY: y(0),
    marcasPrecio: Array.from({ length: 5 }, (_, i) => {
      const valor = precioMin + ((precioMax - precioMin) * i) / 4;
      return { valor, x: x(valor) };
    }),
    marcasGanancia: Array.from(
      { length: Math.round((gananciaMax - gananciaMin) / paso) + 1 },
      (_, i) => {
        const valor = gananciaMax - paso * i;
        return { valor, y: y(valor) };
      },
    ),
    precioSinDemanda: d.precio + d.precioConsumidor / (d.elasticidad * d.trasladoPvpPct / 100),
    precioMin,
    precioMax,
    gananciaMin,
    gananciaMax,
    volumenActualPct: (d.unidades / volumenMax) * 100,
    volumenOptimoPct: r.unidadesOptimas === null ? null : (r.unidadesOptimas / volumenMax) * 100,
  };
}
