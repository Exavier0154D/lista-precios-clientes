import { Injectable, computed, signal, inject } from '@angular/core';
import { Supabase } from './supabase';
import { AuthService } from './auth.service';

export interface MaestroPrecio {
    id: string;
    cliente_id: string;
    producto_id: string;
    vendedor_id: string;
    cliente: string;
    producto: string;
    categoria?: string | null;
    vendedor: string;
    cod_barra: string | null;
    pvp_sin_iva: number | null;
    pvp_con_iva: number | null;
    descuento_pct: number | null;
    costo_sin_iva: number | null;
    costo_con_iva: number | null;
    precio_afiliado_antes_iva: number | null;
    precio_afiliado_mas_iva: number | null;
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
type PrecioRelacional = Omit<
    MaestroPrecio,
    | 'cliente'
    | 'producto'
    | 'vendedor'
    | 'cod_barra'
    | 'cliente_activo'
    | 'producto_activo'
    | 'vendedor_activo'
> & {
    cliente: { nombre: string; activo: boolean };
    producto: { nombre: string; activo: boolean; cod_barra: string | null; categoria?: string | null };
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
    | 'pvp_sin_iva'
    | 'pvp_con_iva'
    | 'descuento_pct'
    | 'costo_sin_iva'
    | 'costo_con_iva'
    | 'precio_afiliado_antes_iva'
    | 'precio_afiliado_mas_iva';
export interface OpcionCatalogo {
    id: string;
    nombre: string;
    cod_barra?: string | null;
}
export interface PresupuestoUnidades {
    anio: number;
    escenario: string;
    vendedor: string;
    razon_social: string;
    categoria: string;
    sku: string;
    unidades: number;
    precio_id?: string | null;
}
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
    private readonly auth = inject(AuthService);
    private cargaVersion = 0;
    readonly registros = signal<MaestroPrecio[]>([]);
    readonly presupuestos = signal<PresupuestoUnidades[]>([]);
    readonly cargandoPresupuestos = signal(false);
    readonly errorPresupuestos = signal('');
    readonly cargando = signal(false);
    readonly error = signal('');
    readonly conectado = signal(false);
    readonly autenticado = this.auth.autenticado;
    readonly clientesCatalogo = signal<OpcionCatalogo[]>([]);
    readonly productosCatalogo = signal<OpcionCatalogo[]>([]);
    readonly vendedoresCatalogo = signal<OpcionCatalogo[]>([]);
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
                (!query || normalize(r.producto).includes(query) ||
                    normalize(r.categoria ?? '').includes(query) || r.cod_barra?.includes(query)),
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
    limpiarDatos() {
        this.cargaVersion++;
        this.registros.set([]);
        this.presupuestos.set([]);
        this.cargandoPresupuestos.set(false);
        this.errorPresupuestos.set('');
        this.clientesCatalogo.set([]);
        this.productosCatalogo.set([]);
        this.vendedoresCatalogo.set([]);
        this.filtros.set({ periodo: '', vendedor: '', cliente: '', busqueda: '' });
        this.conectado.set(false);
        this.cargando.set(false);
        this.error.set('');
    }
    async cargarPresupuestos() {
        if (this.cargandoPresupuestos() || !this.autenticado()) return;
        const version = this.cargaVersion;
        this.cargandoPresupuestos.set(true);
        this.errorPresupuestos.set('');
        try {
            const rows: PresupuestoUnidades[] = [];
            for (let start = 0; ; start += 1000) {
                const { data, error } = await this.db
                    .from('presupuesto_unidades')
                    .select('*')
                    .order('anio', { ascending: false })
                    .order('vendedor')
                    .order('razon_social')
                    .order('sku')
                    .range(start, start + 999)
                    .returns<PresupuestoUnidades[]>();
                if (error) throw new Error(error.message);
                if (version !== this.cargaVersion || !this.autenticado()) return;
                rows.push(...data);
                if (data.length < 1000) break;
            }
            this.presupuestos.set(rows);
        } catch (error) {
            if (version !== this.cargaVersion) return;
            this.errorPresupuestos.set(error instanceof Error ? error.message : 'No se pudo cargar el presupuesto.');
        } finally {
            if (version === this.cargaVersion) this.cargandoPresupuestos.set(false);
        }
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
        if (this.cargando() || !this.autenticado()) return;
        const version = ++this.cargaVersion;
        this.cargando.set(true);
        this.error.set('');
        try {
            const rows: MaestroPrecio[] = [];
            for (let start = 0; ; start += 1000) {
                const { data, error } = await this.db
                    .from('lista_precios_clientes')
                    .select(
                        `*, cliente:clientes!cliente_id!inner(nombre,activo), producto:productos!producto_id!inner(*), vendedor:vendedores!vendedor_id!inner(nombre,activo)`,
                    )
                    .eq('activo', true)
                    .eq('cliente.activo', true)
                    .eq('producto.activo', true)
                    .eq('vendedor.activo', true)
                    .order('id')
                    .range(start, start + 999)
                    .returns<PrecioRelacional[]>();
                if (error) throw new Error(error.message);
                if (version !== this.cargaVersion || !this.autenticado()) return;
                rows.push(
                    ...data.map(({ cliente, producto, vendedor, ...precio }) => ({
                        ...precio,
                        cliente: cliente.nombre,
                        producto: producto.nombre,
                        categoria: producto.categoria ?? null,
                        vendedor: vendedor.nombre,
                        cod_barra: producto.cod_barra,
                        cliente_activo: cliente.activo,
                        producto_activo: producto.activo,
                        vendedor_activo: vendedor.activo,
                    })),
                );
                if (data.length < 1000) break;
            }
            rows.sort(
                (a, b) =>
                    a.vendedor.localeCompare(b.vendedor, 'es') ||
                    a.cliente.localeCompare(b.cliente, 'es') ||
                    a.producto.localeCompare(b.producto, 'es'),
            );
            if (version !== this.cargaVersion || !this.autenticado()) return;
            this.registros.set(rows);
            this.conectado.set(true);
            if (!this.periodos().includes(this.filtros().periodo))
                this.filtrar({ periodo: this.periodos()[0] ?? '' });
        } catch (error) {
            if (version !== this.cargaVersion) return;
            this.conectado.set(false);
            this.error.set(
                error instanceof Error ? error.message : 'No se pudo cargar el tarifario.',
            );
        } finally {
            if (version === this.cargaVersion) this.cargando.set(false);
        }
    }
    async actualizar(row: MaestroPrecio, valores: Record<CampoPrecio, number | null>) {
        if (!this.autenticado() || !this.auth.esAdmin())
            throw new Error('Solo el administrador puede editar precios.');
        this.validar(valores);
        const { data, error } = await this.db
            .from('lista_precios_clientes')
            .update(valores)
            .eq('id', row.id)
            .eq('updated_at', row.updated_at)
            .select('id,updated_at')
            .maybeSingle();
        if (error) throw new Error(error.message);
        if (!data)
            throw new Error('El registro cambió o no tienes permisos. Recarga antes de editar.');
        this.registros.update((rows) =>
            rows.map((r) =>
                r.id === row.id ? { ...r, ...valores, updated_at: data.updated_at } : r,
            ),
        );
    }
    async eliminar(row: MaestroPrecio) {
        if (!this.auth.esAdmin()) throw new Error('Solo el administrador puede borrar registros.');
        const { data, error } = await this.db
            .from('lista_precios_clientes')
            .delete()
            .eq('id', row.id)
            .eq('updated_at', row.updated_at)
            .select('id')
            .maybeSingle();
        if (error) throw new Error(error.message);
        if (!data) throw new Error('El registro cambió o no tienes permisos. Actualiza los datos antes de borrarlo.');
        this.registros.update((rows) => rows.filter((r) => r.id !== row.id));
    }
    private validar(valores: Record<CampoPrecio, number | null>) {
        for (const [key, value] of Object.entries(valores)) {
            if (
                value !== null &&
                (!Number.isFinite(value) ||
                    value < 0 ||
                    value > (key === 'descuento_pct' ? 100 : 999999.9999))
            )
                throw new Error('Revisa los importes y el descuento (0–100).');
        }
    }
    async cargarCatalogos() {
        if (!this.autenticado()) throw new Error('La sesión es de solo lectura.');
        const [clientes, productos, vendedores] = await Promise.all([
            this.db.from('clientes').select('id,nombre').eq('activo', true).order('nombre'),
            this.db
                .from('productos')
                .select('id,nombre,cod_barra')
                .eq('activo', true)
                .order('nombre'),
            this.db.from('vendedores').select('id,nombre').eq('activo', true).order('nombre'),
        ]);
        if (clientes.error || productos.error || vendedores.error)
            throw new Error(
                clientes.error?.message || productos.error?.message || vendedores.error?.message,
            );
        this.clientesCatalogo.set(clientes.data ?? []);
        this.productosCatalogo.set(productos.data ?? []);
        this.vendedoresCatalogo.set(vendedores.data ?? []);
    }
    async crear(
        ids: { cliente_id: string; producto_id: string; vendedor_id: string; periodo: string },
        valores: Record<CampoPrecio, number | null>,
    ) {
        if (!this.autenticado() || !this.auth.esAdmin())
            throw new Error('Solo el administrador puede añadir precios.');
        if (!ids.cliente_id || !ids.producto_id || !ids.vendedor_id || !ids.periodo.trim())
            throw new Error('Selecciona vendedor, cliente, producto y período.');
        this.validar(valores);
        const { error } = await this.db.from('lista_precios_clientes').insert({
            ...ids,
            ...valores,
            activo: true,
        });
        if (error) throw new Error(error.message);
        await this.cargar();
    }
}
