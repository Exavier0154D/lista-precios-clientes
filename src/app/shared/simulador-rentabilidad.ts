/**
 * Modelo de rentabilidad por precio B2B.
 *
 * - El cliente traslada al PVP una fracción τ del cambio porcentual del precio B2B
 *   (τ = 100 % significa que mantiene su margen porcentual):
 *     PVP(p) = PVP₀ · (1 + τ · (p / p₀ − 1))
 * - La demanda tiene elasticidad constante e respecto del PVP:
 *     Q(p) = Q₀ · (PVP(p) / PVP₀)^(−e)
 * - Utilidad operativa: G(p) = (p − c) · Q(p) − CF
 *
 * Con k = p₀ · (1 − τ) / τ, la condición G'(p) = 0 da p* = (k + e · c) / (e − 1).
 * Solo existe un máximo si e > 1 (demanda elástica), τ > 0 y c > 0.
 */
export interface DatosRentabilidad {
  precio: number;
  precioConsumidor: number;
  costoUnitario: number;
  unidades: number;
  elasticidad: number;
  trasladoPvpPct: number;
  costosFijos: number;
}

export type MotivoSinOptimo =
  | 'sin-pvp'
  | 'sin-demanda'
  | 'sin-elasticidad'
  | 'sin-traslado'
  | 'inelastica'
  | 'sin-costo';

export interface ResultadoRentabilidad {
  equilibrio: number | null;
  precioOptimo: number | null;
  unidadesOptimas: number | null;
  gananciaActual: number;
  gananciaOptima: number | null;
  diferencia: number | null;
  motivoSinOptimo: MotivoSinOptimo | null;
  /** El óptimo se aleja más de ±{@link RANGO_CONFIABLE} del precio actual. */
  fueraDeRango: boolean;
}

export interface GraficoRentabilidad {
  linea: string;
  actual: { x: number; y: number };
  optimo: { x: number; y: number } | null;
  ceroY: number;
  marcasPrecio: { valor: number; x: number }[];
  marcasGanancia: { valor: number; y: number }[];
  precioMin: number;
  precioMax: number;
  gananciaMin: number;
  gananciaMax: number;
  volumenActualPct: number;
  volumenOptimoPct: number | null;
}

/** Fuera de este cambio relativo de precio, una elasticidad constante deja de ser un supuesto fiable. */
export const RANGO_CONFIABLE = 0.3;

/** Supuesto inicial editable: con e ≤ 1 el modelo no tiene un precio óptimo. */
export const ELASTICIDAD_INICIAL = 2;

export function calcularRentabilidad(d: DatosRentabilidad): ResultadoRentabilidad | null {
  if (
    Object.values(d).some((valor) => !Number.isFinite(valor) || valor < 0) ||
    d.precio <= 0 ||
    d.trasladoPvpPct > 100
  )
    return null;

  const margen = d.precio - d.costoUnitario;
  const gananciaActual = margen * d.unidades - d.costosFijos;
  const equilibrio = margen > 0 ? Math.ceil(d.costosFijos / margen) : null;
  const sinOptimo = (motivoSinOptimo: MotivoSinOptimo): ResultadoRentabilidad => ({
    equilibrio,
    precioOptimo: null,
    unidadesOptimas: null,
    gananciaActual,
    gananciaOptima: null,
    diferencia: null,
    motivoSinOptimo,
    fueraDeRango: false,
  });

  if (d.precioConsumidor === 0) return sinOptimo('sin-pvp');
  if (d.unidades === 0) return sinOptimo('sin-demanda');
  if (d.elasticidad === 0) return sinOptimo('sin-elasticidad');
  if (d.trasladoPvpPct === 0) return sinOptimo('sin-traslado');
  // Con e ≤ 1 subir el precio siempre aumenta la utilidad en el modelo: no hay máximo.
  if (d.elasticidad <= 1) return sinOptimo('inelastica');
  // Sin costo de producción el máximo depende solo del margen del cliente y no es significativo.
  if (d.costoUnitario === 0) return sinOptimo('sin-costo');

  const traslado = d.trasladoPvpPct / 100;
  const k = (d.precio * (1 - traslado)) / traslado;
  const precioOptimo = (k + d.elasticidad * d.costoUnitario) / (d.elasticidad - 1);
  const unidadesOptimas = demandaEstimada(d, precioOptimo);
  const gananciaOptima = (precioOptimo - d.costoUnitario) * unidadesOptimas - d.costosFijos;
  return {
    equilibrio,
    precioOptimo,
    unidadesOptimas,
    gananciaActual,
    gananciaOptima,
    diferencia: gananciaOptima - gananciaActual,
    motivoSinOptimo: null,
    fueraDeRango: Math.abs(precioOptimo / d.precio - 1) > RANGO_CONFIABLE + 1e-9,
  };
}

export function precioConsumidorEstimado(d: DatosRentabilidad, precio: number): number {
  return d.precioConsumidor * (1 + (d.trasladoPvpPct / 100) * (precio / d.precio - 1));
}

export function demandaEstimada(d: DatosRentabilidad, precio: number): number {
  if (d.precioConsumidor <= 0 || d.precio <= 0) return d.unidades;
  const pvp = precioConsumidorEstimado(d, precio);
  if (pvp <= 0) return d.unidades;
  return d.unidades * (pvp / d.precioConsumidor) ** -d.elasticidad;
}

export function crearGraficoRentabilidad(
  d: DatosRentabilidad,
  r: ResultadoRentabilidad | null,
): GraficoRentabilidad | null {
  if (!r || d.precioConsumidor <= 0 || d.elasticidad <= 0 || d.trasladoPvpPct <= 0 || d.unidades <= 0) return null;

  const optimo = r.precioOptimo ?? d.precio;
  const precioMin = Math.max(d.precio * 0.05, Math.min(d.precio * 0.5, optimo * 0.9));
  const precioMax = Math.max(d.precio * 1.5, optimo * 1.1);
  const precioEn = (i: number) => precioMin + ((precioMax - precioMin) * i) / 60;
  const gananciaEn = (precio: number) =>
    (precio - d.costoUnitario) * demandaEstimada(d, precio) - d.costosFijos;
  const muestras = Array.from({ length: 61 }, (_, i) => gananciaEn(precioEn(i)));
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
      .map((ganancia, i) => `${x(precioEn(i)).toFixed(1)},${y(ganancia).toFixed(1)}`)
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
    precioMin,
    precioMax,
    gananciaMin,
    gananciaMax,
    volumenActualPct: (d.unidades / volumenMax) * 100,
    volumenOptimoPct: r.unidadesOptimas === null ? null : (r.unidadesOptimas / volumenMax) * 100,
  };
}
