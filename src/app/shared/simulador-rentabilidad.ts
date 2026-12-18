/**
 * Modelo de rentabilidad por precio B2B, presentado como escenarios
 * ("¿qué pasa si subo o bajo el precio?") en lugar de un precio óptimo teórico.
 *
 * - El cliente traslada al PVP una fracción τ del cambio porcentual del precio B2B
 *   (τ = 100 % significa que mantiene su margen porcentual):
 *     PVP(p) = PVP₀ · (1 + τ · (p / p₀ − 1))
 * - La demanda tiene elasticidad constante e respecto del PVP:
 *     Q(p) = Q₀ · (PVP(p) / PVP₀)^(−e)
 * - Utilidad operativa: G(p) = (p − c) · Q(p) − CF
 *
 * Solo se comparan precios cercanos al actual (±{@link RANGO_PRUEBA}), donde
 * una elasticidad constante es un supuesto razonable.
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

export type MotivoSinPrediccion = 'sin-pvp' | 'sin-demanda' | 'sin-costo';

export interface Escenario {
  /** Cambio del precio B2B respecto del actual, en %. */
  cambioPct: number;
  precio: number;
  pvp: number;
  unidades: number;
  utilidad: number;
  /** Utilidad del escenario menos la utilidad al precio actual. */
  diferencia: number;
}

export interface ResultadoRentabilidad {
  equilibrio: number | null;
  gananciaActual: number;
  /** Escenarios de precio de menor a mayor; vacío si falta un dato para predecir. */
  escenarios: Escenario[];
  /** El escenario con mayor utilidad; null si no hay escenarios. */
  mejor: Escenario | null;
  motivoSinPrediccion: MotivoSinPrediccion | null;
}

export interface GraficoRentabilidad {
  linea: string;
  actual: { x: number; y: number };
  prueba: { x: number; y: number };
  ceroY: number;
  marcasPrecio: { valor: number; x: number }[];
  marcasGanancia: { valor: number; y: number }[];
  precioMin: number;
  precioMax: number;
  gananciaMin: number;
  gananciaMax: number;
}

/** Cambio máximo de precio que se deja probar: más lejos, la elasticidad constante deja de ser fiable. */
export const RANGO_PRUEBA = 30;

/** Cambios de precio (en %) que se muestran en la tabla de escenarios. */
export const CAMBIOS_ESCENARIO = [-20, -10, -5, 0, 5, 10, 20];

/** Supuesto inicial editable: sensibilidad "normal". */
export const ELASTICIDAD_INICIAL = 2;

/** Atajos en lenguaje simple para la elasticidad. */
export const NIVELES_SENSIBILIDAD = [
  { etiqueta: 'Poco', elasticidad: 1.2 },
  { etiqueta: 'Normal', elasticidad: 2 },
  { etiqueta: 'Mucho', elasticidad: 3 },
] as const;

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
  const motivoSinPrediccion: MotivoSinPrediccion | null =
    d.precioConsumidor === 0 ? 'sin-pvp' : d.unidades === 0 ? 'sin-demanda' : d.costoUnitario === 0 ? 'sin-costo' : null;
  const escenarios = motivoSinPrediccion
    ? []
    : CAMBIOS_ESCENARIO.map((cambio) => simularCambio(d, cambio, gananciaActual));
  const mejor = escenarios.reduce<Escenario | null>(
    // Ante un empate se prefiere el cambio más pequeño.
    (a, b) => (!a || b.utilidad > a.utilidad + 1e-9 || (Math.abs(b.utilidad - a.utilidad) <= 1e-9 && Math.abs(b.cambioPct) < Math.abs(a.cambioPct)) ? b : a),
    null,
  );
  return { equilibrio, gananciaActual, escenarios, mejor, motivoSinPrediccion };
}

/** Resultado estimado si el precio B2B cambia `cambioPct` % respecto del actual. */
export function simularCambio(d: DatosRentabilidad, cambioPct: number, gananciaActual?: number): Escenario {
  const precio = d.precio * (1 + cambioPct / 100);
  const unidades = demandaEstimada(d, precio);
  const utilidad = (precio - d.costoUnitario) * unidades - d.costosFijos;
  const base = gananciaActual ?? (d.precio - d.costoUnitario) * d.unidades - d.costosFijos;
  return {
    cambioPct,
    precio,
    pvp: precioConsumidorEstimado(d, precio),
    unidades,
    utilidad,
    diferencia: utilidad - base,
  };
}

/** Cambio % de unidades vendidas si el PVP sube `subidaPct` %, con la elasticidad dada. */
export function cambioUnidadesPct(elasticidad: number, subidaPct = 10): number {
  return ((1 + subidaPct / 100) ** -elasticidad - 1) * 100;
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
  cambioPrueba = 0,
): GraficoRentabilidad | null {
  if (!r || r.motivoSinPrediccion) return null;

  const precioMin = d.precio * (1 - RANGO_PRUEBA / 100);
  const precioMax = d.precio * (1 + RANGO_PRUEBA / 100);
  const precioEn = (i: number) => precioMin + ((precioMax - precioMin) * i) / 60;
  const gananciaEn = (precio: number) =>
    (precio - d.costoUnitario) * demandaEstimada(d, precio) - d.costosFijos;
  const muestras = Array.from({ length: 61 }, (_, i) => gananciaEn(precioEn(i)));
  if (muestras.some((valor) => !Number.isFinite(valor))) return null;

  const minimo = Math.min(0, ...muestras);
  const maximo = Math.max(0, ...muestras);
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
  const cambio = Math.max(-RANGO_PRUEBA, Math.min(RANGO_PRUEBA, cambioPrueba));
  const precioPrueba = d.precio * (1 + cambio / 100);

  return {
    linea: muestras
      .map((ganancia, i) => `${x(precioEn(i)).toFixed(1)},${y(ganancia).toFixed(1)}`)
      .join(' '),
    actual: { x: x(d.precio), y: y(r.gananciaActual) },
    prueba: { x: x(precioPrueba), y: y(gananciaEn(precioPrueba)) },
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
  };
}
