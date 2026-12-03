import { Component, computed, effect, inject, signal, OnInit, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SmartSelect } from './shared/smart-select';
import { TarifarioService, MaestroPrecio, CampoPrecio, OpcionCatalogo } from './services/tarifario.service';
import { calcularRentabilidad, crearGraficoRentabilidad, DatosRentabilidad } from './shared/simulador-rentabilidad';
import { AuthService } from './services/auth.service';
import { Login } from './login';
@Component({
    selector: 'app-root',
    standalone: true,
    imports: [FormsModule, SmartSelect, Login],
    templateUrl: './app.html',
    styleUrls: ['./app.css', './app-motion.css', './app-layout.css', './app-print.css', './app-simulator.css', './app-navigation.css', './app-modal.css'],
})
export class App implements OnInit {
    readonly t = inject(TarifarioService);
    readonly auth = inject(AuthService);
    readonly saliendo = signal(false);
    readonly errorSesion = signal('');
    constructor() {
        effect(() => {
            const estado = this.auth.estado();
            if (estado === 'sesion') untracked(() => void this.t.cargar());
            if (estado === 'sin-sesion') untracked(() => this.t.limpiarDatos());
        });
    }
    readonly seccion = signal<'tarifario' | 'simulador'>('tarifario');
    readonly vista = signal<'detalle' | 'resumen'>('detalle');
    readonly orden = signal<{ campo: keyof MaestroPrecio; asc: boolean }>({
        campo: 'vendedor',
        asc: true,
    });
    readonly editando = signal<string | null>(null);
    readonly eliminando = signal<MaestroPrecio | null>(null);
    readonly borrando = signal(false);
    readonly registroEditando = computed(
        () => this.t.registros().find((row) => row.id === this.editando()) ?? null,
    );
    codigoNuevo() {
        return (
            this.t.productosCatalogo().find((item) => item.id === this.nuevo.producto_id)
                ?.cod_barra ?? ''
        );
    }
    readonly guardando = signal(false);
    readonly creando = signal(false);
    nuevo = { vendedor_id: '', cliente_id: '', producto_id: '', periodo: '' };
    private etiquetasCatalogo(items: OpcionCatalogo[], conCodigo = false) {
        const counts = new Map<string, number>();
        const labels = items.map((item) => conCodigo && item.cod_barra
            ? `${item.nombre} · ${item.cod_barra}` : item.nombre);
        for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
        return items.map((item, index) => ({
            id: item.id,
            texto: counts.get(labels[index])! > 1
                ? `${labels[index]} · #${item.id.slice(0, 8)}` : labels[index],
        }));
    }
    readonly vendedoresNuevo = computed(() => this.etiquetasCatalogo(this.t.vendedoresCatalogo()));
    readonly clientesNuevo = computed(() => this.etiquetasCatalogo(this.t.clientesCatalogo()));
    readonly productosNuevo = computed(() => this.etiquetasCatalogo(this.t.productosCatalogo(), true));
    readonly nombresVendedoresNuevo = computed(() => this.vendedoresNuevo().map((item) => item.texto));
    readonly nombresClientesNuevo = computed(() => this.clientesNuevo().map((item) => item.texto));
    readonly nombresProductosNuevo = computed(() => this.productosNuevo().map((item) => item.texto));
    textoCatalogo(items: { id: string; texto: string }[], id: string) {
        return items.find((item) => item.id === id)?.texto ?? '';
    }
    elegirCatalogo(items: { id: string; texto: string }[], texto: string, campo: 'vendedor_id' | 'cliente_id' | 'producto_id') {
        this.nuevo[campo] = items.find((item) => item.texto === texto)?.id ?? '';
    }
    readonly opcionesComparacion = computed(() => this.productosComparables().map((p) => p[1]));
    readonly textoComparacion = computed(() => this.productosComparables().find((p) => p[0] === this.productoComparado())?.[1] ?? '');
    seleccionarComparacion(texto: string) {
        this.productoComparado.set(this.productosComparables().find((p) => p[1] === texto)?.[0] ?? '');
    }
    readonly aviso = signal('');
    readonly productoComparado = signal('');
    readonly preparandoImpresion = signal(false);
    readonly registroSimuladorId = signal('');
    readonly opcionesSimulador = computed(() =>
        this.t.registros()
            .filter((r) => r.pvp_sin_iva !== null && r.costo_sin_iva !== null)
            .sort((a, b) =>
                a.producto.localeCompare(b.producto, 'es') ||
                a.cliente.localeCompare(b.cliente, 'es') ||
                a.periodo.localeCompare(b.periodo, 'es'),
            ),
    );
    readonly opcionesBuscadorSimulador = computed(() => {
        const repetidas = new Map<string, number>();
        return this.opcionesSimulador().map((r) => {
            const base = `${r.producto} · ${r.cliente} · ${r.vendedor} · ${r.periodo}`;
            const numero = (repetidas.get(base) ?? 0) + 1;
            repetidas.set(base, numero);
            return { id: r.id, texto: numero === 1 ? base : `${base} · #${r.id.slice(0, 8)}` };
        });
    });
    readonly textosBuscadorSimulador = computed(() =>
        this.opcionesBuscadorSimulador().map((opcion) => opcion.texto),
    );
    readonly textoRegistroSimulador = computed(
        () =>
            this.opcionesBuscadorSimulador().find((opcion) => opcion.id === this.registroSimuladorId())
                ?.texto ?? '',
    );
    readonly registroSimulador = computed(() =>
        this.t.registros().find((r) => r.id === this.registroSimuladorId()) ?? null,
    );
    readonly datosSimulador = signal<DatosRentabilidad>({
        precio: 2.5,
        costoUnitario: 1.5,
        unidades: 200,
        cambioDemanda: 100,
        costosFijos: 150,
    });
    readonly resultadoSimulador = computed(() => calcularRentabilidad(this.datosSimulador()));
    readonly graficoSimulador = computed(() =>
        crearGraficoRentabilidad(this.datosSimulador(), this.resultadoSimulador()),
    );
    seleccionarTextoSimulador(texto: string) {
        const id = this.opcionesBuscadorSimulador().find((opcion) => opcion.texto === texto)?.id ?? '';
        this.seleccionarRegistroSimulador(id);
    }
    seleccionarRegistroSimulador(id: string) {
        const row = this.opcionesSimulador().find((r) => r.id === id);
        this.registroSimuladorId.set(row?.id ?? '');
        if (row) {
            this.datosSimulador.update((datos) => ({
                ...datos,
                precio: row.pvp_sin_iva!,
                costoUnitario: row.costo_sin_iva!,
            }));
        } else {
            this.datosSimulador.update((datos) => ({ ...datos, precio: 2.5, costoUnitario: 1.5 }));
        }
    }
    actualizarSimulador(campo: keyof DatosRentabilidad, valor: number | string | null) {
        this.datosSimulador.update((datos) => ({ ...datos, [campo]: Number(valor) }));
    }
    numero(value: number | null) {
        return value === null ? '—' : value.toLocaleString('es-EC', { maximumFractionDigits: 2 });
    }
    readonly listaImpresion = computed(() => {
        const grupos = new Map<
            string,
            { vendedor: string; cliente: string; registros: MaestroPrecio[] }
        >();
        for (const row of this.filas()) {
            const key = JSON.stringify([row.vendedor_id, row.cliente_id]);
            if (!grupos.has(key))
                grupos.set(key, { vendedor: row.vendedor, cliente: row.cliente, registros: [] });
            grupos.get(key)!.registros.push(row);
        }
        return [...grupos.values()].sort(
            (a, b) =>
                a.vendedor.localeCompare(b.vendedor, 'es') ||
                a.cliente.localeCompare(b.cliente, 'es'),
        );
    });
    async imprimir() {
        if (!this.filas().length || this.t.cargando() || this.preparandoImpresion()) return;
        await this.abrirImpresion();
    }
    async imprimirSimulacion() {
        if (!this.resultadoSimulador() || this.preparandoImpresion()) return;
        await this.abrirImpresion();
    }
    private async abrirImpresion() {
        this.preparandoImpresion.set(true);
        try {
            const logo = new Image();
            logo.src = 'healthy-drinks-logo.png';
            await logo.decode();
            await document.fonts.ready;
            await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
            window.print();
        } catch {
            this.aviso.set(
                'No se pudo cargar el logo para imprimir. Reintenta cuando termine de cargar la página.',
            );
        } finally {
            this.preparandoImpresion.set(false);
        }
    }
    borrador: Record<CampoPrecio, number | null> = {
        pvp_sin_iva: null,
        pvp_con_iva: null,
        descuento_pct: null,
        costo_sin_iva: null,
        costo_con_iva: null,
        precio_afiliado_antes_iva: null,
        precio_afiliado_mas_iva: null,
    };
    readonly campos: { key: CampoPrecio; label: string }[] = [
        { key: 'pvp_sin_iva', label: 'PVP SIN IVA' },
        { key: 'pvp_con_iva', label: 'PVP CON IVA' },
        { key: 'descuento_pct', label: 'DESCUENTO' },
        { key: 'costo_sin_iva', label: 'COSTO CLIENTE ANTES DE IVA' },
        { key: 'costo_con_iva', label: 'COSTO CLIENTE MAS IVA' },
        { key: 'precio_afiliado_antes_iva', label: 'PRECIO AFILIADO ANTES DE IVA' },
        { key: 'precio_afiliado_mas_iva', label: 'PRECIO AFILIADO MAS IVA' },
    ];
    readonly columnas: { key: keyof MaestroPrecio; label: string }[] = [
        { key: 'vendedor', label: 'VENDEDOR' },
        { key: 'cliente', label: 'CLIENTE' },
        { key: 'producto', label: 'PRODUCTO' },
        { key: 'cod_barra', label: 'CÓDIGO DE BARRAS' },
        ...this.campos,
    ];
    readonly filas = computed(() => {
        const { campo, asc } = this.orden();
        return [...this.t.filtrados()].sort((a, b) => {
            const x = a[campo],
                y = b[campo];
            if (x === null) return y === null ? 0 : 1;
            if (y === null) return -1;
            return (
                (typeof x === 'number' && typeof y === 'number'
                    ? x - y
                    : String(x).localeCompare(String(y), 'es')) * (asc ? 1 : -1)
            );
        });
    });
    readonly productosComparables = computed(() =>
        [...new Map(this.t.filtrados().map((r) => [r.producto_id, r.producto])).entries()].sort(
            (a, b) => a[1].localeCompare(b[1]),
        ),
    );
    readonly comparacion = computed(() =>
        this.t
            .filtrados()
            .filter((r) => r.producto_id === this.productoComparado())
            .sort((a, b) => (a.costo_con_iva ?? Infinity) - (b.costo_con_iva ?? Infinity)),
    );
    readonly mejorCosto = computed(
        () => this.comparacion().find((r) => r.costo_con_iva !== null)?.costo_con_iva ?? null,
    );
    readonly mayorDescuento = computed(() => {
        const values = this.comparacion()
            .map((r) => r.descuento_pct)
            .filter((v): v is number => v !== null);
        return values.length ? Math.max(...values) : null;
    });
    ngOnInit() {
        void this.auth.inicializar();
    }
    async cerrarSesion() {
        if (this.saliendo()) return;
        this.errorSesion.set('');
        this.saliendo.set(true);
        try {
            await this.auth.salir();
            this.editando.set(null);
            this.creando.set(false);
            this.eliminando.set(null);
        } catch (error) {
            this.errorSesion.set(error instanceof Error ? error.message : 'No se pudo cerrar sesión.');
        } finally {
            this.saliendo.set(false);
        }
    }
    ordenar(campo: keyof MaestroPrecio) {
        this.orden.update((o) => ({ campo, asc: o.campo === campo ? !o.asc : true }));
    }
    editar(row: MaestroPrecio) {
        if (!this.auth.esAdmin()) return;
        this.aviso.set('');
        for (const { key } of this.campos) this.borrador[key] = row[key];
        this.editando.set(row.id);
    }
    async abrirNuevo() {
        if (!this.auth.esAdmin()) return;
        this.aviso.set('');
        try {
            await this.t.cargarCatalogos();
            this.nuevo = {
                vendedor_id: '',
                cliente_id: '',
                producto_id: '',
                periodo: this.t.filtros().periodo,
            };
            for (const { key } of this.campos) this.borrador[key] = null;
            this.creando.set(true);
        } catch (e) {
            this.aviso.set(e instanceof Error ? e.message : 'No se pudieron cargar las opciones.');
        }
    }
    async guardarNuevo() {
        if (!this.auth.esAdmin()) return;
        this.guardando.set(true);
        this.aviso.set('');
        try {
            await this.t.crear(this.nuevo, { ...this.borrador });
            this.creando.set(false);
            this.aviso.set('Registro creado.');
        } catch (e) {
            this.aviso.set(e instanceof Error ? e.message : 'No se pudo crear el registro.');
        } finally {
            this.guardando.set(false);
        }
    }
    async guardar(row: MaestroPrecio) {
        if (!this.auth.esAdmin()) return;
        this.guardando.set(true);
        this.aviso.set('');
        try {
            await this.t.actualizar(row, { ...this.borrador });
            this.editando.set(null);
            this.aviso.set('Cambios guardados.');
        } catch (e) {
            this.aviso.set(e instanceof Error ? e.message : 'No se pudo guardar.');
        } finally {
            this.guardando.set(false);
        }
    }
    async confirmarBorrado() {
        const row = this.eliminando();
        if (!row || this.borrando() || !this.auth.esAdmin()) return;
        this.borrando.set(true);
        this.aviso.set('');
        try {
            await this.t.eliminar(row);
            this.eliminando.set(null);
            this.aviso.set('Registro borrado.');
        } catch (error) {
            this.aviso.set(error instanceof Error ? error.message : 'No se pudo borrar el registro.');
        } finally {
            this.borrando.set(false);
        }
    }
    dinero(value: number | null) {
        return value === null
            ? '—'
            : new Intl.NumberFormat('es-EC', {
                  style: 'currency',
                  currency: 'USD',
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
              }).format(value);
    }
    porcentaje(value: number | null) {
        return value === null
            ? '—'
            : `${value.toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
    }
    readonly exportando = signal(false);
    async exportar() {
        if (this.exportando() || this.t.cargando() || !this.filas().length) return;
        const rows = [...this.filas()];
        const periodo = this.t.filtros().periodo;
        this.exportando.set(true);
        try {
            const { crearExcelTarifario } = await import('./shared/exportar-tarifario');
            const buffer = await crearExcelTarifario(rows);
            const url = URL.createObjectURL(
                new Blob([new Uint8Array(buffer)], {
                    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                }),
            );
            const a = document.createElement('a');
            a.href = url;
            a.download = `tarifario-${periodo}.xlsx`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            this.aviso.set('Excel generado con los registros seleccionados.');
        } catch {
            this.aviso.set('No se pudo generar el Excel. Intenta descargarlo nuevamente.');
        } finally {
            this.exportando.set(false);
        }
    }
}
