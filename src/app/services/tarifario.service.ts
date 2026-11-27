import { Injectable, computed, signal, inject, DestroyRef } from '@angular/core';
import { Supabase } from './supabase';

export interface MaestroPrecio {
  id: string;
  cliente_id: string;
  producto_id: string;
  vendedor_id: string;
  cliente: string;
  producto: string;
  vendedor: string;
  cod_barra: string | null;
  pvp_sin_iva: number | null;
  pvp_con_iva: number | null;
  descuento_pct: number | null;
  costo_sin_iva: number | null;
  costo_con_iva: number | null;
  periodo: string;
  activo: boolean;
  cliente_activo: boolean;
  producto_activo: boolean;
  vendedor_activo: boolean;
  created_at: string;
  updated_at: string;
}
export interface FiltrosTarifario {
  periodo: string;
  vendedor: string;
  cliente: string;
  busqueda: string;
}
type PrecioRelacional = Omit<MaestroPrecio, 'cliente' | 'producto' | 'vendedor' | 'cod_barra' | 'cliente_activo' | 'producto_activo' | 'vendedor_activo'> & {
  cliente: { nombre: string; activo: boolean };
  producto: { nombre: string; activo: boolean; cod_barra: string | null };
  vendedor: { nombre: string; activo: boolean };
};
export interface ResumenVendedor {
  vendedor: string;
  clientes: number;
  registros: number;
  productos: number;
  descuento: number | null;
  minimo: number | null;
  maximo: number | null;
}
export type CampoPrecio =
  'pvp_sin_iva' | 'pvp_con_iva' | 'descuento_pct' | 'costo_sin_iva' | 'costo_con_iva';
export const promedio = (values: (number | null)[]) => {
  const valid = values.filter((v): v is number => v !== null);
  return valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
};
const unique = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b, 'es'));
const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
@Injectable({ providedIn: 'root' })
export class TarifarioService {
  private readonly db = inject(Supabase).client;
  readonly registros = signal<MaestroPrecio[]>([]);
  readonly cargando = signal(false);
  readonly error = signal('');
  readonly conectado = signal(false);
  readonly autenticado = signal(false);
  readonly filtros = signal<FiltrosTarifario>({
    periodo: '',
    vendedor: '',
    cliente: '',
    busqueda: '',
  });
  readonly periodos = computed(() => unique(this.registros().map((r) => r.periodo)).reverse());
  readonly vendedores = computed(() =>
    unique(
      this.registros()
        .filter((r) => r.periodo === this.filtros().periodo)
        .map((r) => r.vendedor),
    ),
  );
  readonly clientes = computed(() =>
    unique(
      this.registros()
        .filter(
          (r) =>
            r.periodo === this.filtros().periodo &&
            (!this.filtros().vendedor || r.vendedor === this.filtros().vendedor),
        )
        .map((r) => r.cliente),
    ),
  );
  readonly filtrados = computed(() => {
    const f = this.filtros(),
      query = normalize(f.busqueda.trim());
    return this.registros().filter(
      (r) =>
        r.periodo === f.periodo &&
        (!f.vendedor || r.vendedor === f.vendedor) &&
        (!f.cliente || r.cliente === f.cliente) &&
        (!query || normalize(r.producto).includes(query) || r.cod_barra?.includes(query)),
    );
  });
  readonly kpis = computed(() => {
    const rows = this.filtrados();
    return {
      registros: rows.length,
      clientes: new Set(rows.map((r) => r.cliente_id)).size,
      productos: new Set(rows.map((r) => r.producto_id)).size,
      descuento: promedio(rows.map((r) => r.descuento_pct)),
      diferencia: promedio(
        rows.map((r) =>
          r.pvp_con_iva !== null && r.costo_con_iva !== null
            ? r.pvp_con_iva - r.costo_con_iva
            : null,
        ),
      ),
    };
  });
  readonly resumen = computed<ResumenVendedor[]>(() =>
    unique(this.filtrados().map((r) => r.vendedor)).map((vendedor) => {
      const rows = this.filtrados().filter((r) => r.vendedor === vendedor);
      const prices = rows.map((r) => r.costo_con_iva).filter((v): v is number => v !== null);
      return {
        vendedor,
        clientes: new Set(rows.map((r) => r.cliente_id)).size,
        registros: rows.length,
        productos: new Set(rows.map((r) => r.producto_id)).size,
        descuento: promedio(rows.map((r) => r.descuento_pct)),
        minimo: prices.length ? Math.min(...prices) : null,
        maximo: prices.length ? Math.max(...prices) : null,
      };
    }),
  );
  constructor() {
    const { data } = this.db.auth.onAuthStateChange((_event, session) =>
      this.autenticado.set(!!session?.user && !session.user.is_anonymous),
    );
    inject(DestroyRef).onDestroy(() => data.subscription.unsubscribe());
  }
  filtrar(patch: Partial<FiltrosTarifario>) {
    this.filtros.update((f) => ({
      ...f,
      ...patch,
      ...(patch.periodo !== undefined
        ? { vendedor: '', cliente: '' }
        : patch.vendedor !== undefined
          ? { cliente: '' }
          : {}),
    }));
  }
  limpiar() {
    this.filtrar({ vendedor: '', cliente: '', busqueda: '' });
  }
  async cargar() {
    if (this.cargando()) return;
    this.cargando.set(true);
    this.error.set('');
    try {
      const rows: MaestroPrecio[] = [];
      for (let start = 0; ; start += 1000) {
        const { data, error } = await this.db
          .from('lista_precios_clientes')
          .select(`*, cliente:clientes!cliente_id!inner(nombre,activo), producto:productos!producto_id!inner(nombre,cod_barra,activo), vendedor:vendedores!vendedor_id!inner(nombre,activo)`)
          .eq('activo', true)
          .eq('cliente.activo', true)
          .eq('producto.activo', true)
          .eq('vendedor.activo', true)
          .order('id')
          .range(start, start + 999)
          .returns<PrecioRelacional[]>();
        if (error) throw new Error(error.message);
        rows.push(...data.map(({ cliente, producto, vendedor, ...precio }) => ({
          ...precio, cliente: cliente.nombre, producto: producto.nombre, vendedor: vendedor.nombre,
          cod_barra: producto.cod_barra, cliente_activo: cliente.activo,
          producto_activo: producto.activo, vendedor_activo: vendedor.activo,
        })));
        if (data.length < 1000) break;
      }
      rows.sort((a, b) => a.vendedor.localeCompare(b.vendedor, 'es') || a.cliente.localeCompare(b.cliente, 'es') || a.producto.localeCompare(b.producto, 'es'));
      this.registros.set(rows);
      this.conectado.set(true);
      if (!this.periodos().includes(this.filtros().periodo))
        this.filtrar({ periodo: this.periodos()[0] ?? '' });
    } catch (error) {
      this.conectado.set(false);
      this.error.set(error instanceof Error ? error.message : 'No se pudo cargar el tarifario.');
    } finally {
      this.cargando.set(false);
    }
  }
  async actualizar(row: MaestroPrecio, valores: Record<CampoPrecio, number | null>) {
    if (!this.autenticado()) throw new Error('La sesión es de solo lectura.');
    for (const [key, value] of Object.entries(valores)) {
      if (
        value !== null &&
        (!Number.isFinite(value) ||
          value < 0 ||
          value > (key === 'descuento_pct' ? 100 : 999999.9999))
      )
        throw new Error('Revisa los importes y el descuento (0–100).');
    }
    const { data, error } = await this.db
      .from('lista_precios_clientes')
      .update(valores)
      .eq('id', row.id)
      .eq('updated_at', row.updated_at)
      .select('id,updated_at')
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error('El registro cambió o no tienes permisos. Recarga antes de editar.');
    this.registros.update((rows) =>
      rows.map((r) => (r.id === row.id ? { ...r, ...valores, updated_at: data.updated_at } : r)),
    );
  }
}
