import { Component, computed, effect, inject, signal, OnInit, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SmartSelect } from './shared/smart-select';
import { TarifarioService, MaestroPrecio, CampoPrecio, OpcionCatalogo, PresupuestoUnidades } from './services/tarifario.service';
import { calcularRentabilidad, cambioUnidadesPct, crearGraficoRentabilidad, simularCambio, DatosRentabilidad, ELASTICIDAD_INICIAL, MotivoSinPrediccion, NIVELES_SENSIBILIDAD, RANGO_PRUEBA } from './shared/simulador-rentabilidad';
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
            if (estado === 'sesion') untracked(() => {
                void this.t.cargar();
                void this.t.cargarPresupuestos();
            });
            if (estado === 'sin-sesion') untracked(() => {
                this.t.limpiarDatos();
                this.presupuestoSimuladorKey.set('');
                this.registroSimuladorId.set('');
            });
        });
        effect(() => {
            const presupuesto = this.presupuestoSimulador();
            const candidatos = this.candidatosPresupuesto();
            if (!presupuesto) return;
            if (presupuesto.precio_id) {
                if (this.registroSimuladorId() === presupuesto.precio_id) return;
                const precioGuardado = this.t.registros().find((row) => row.id === presupuesto.precio_id);
                if (precioGuardado) untracked(() => this.aplicarPrecioSimulador(precioGuardado));
                return;
            }
            if (this.registroSimuladorId()) return;
            if (!candidatos.length) return;
            if (candidatos.length > 1 && candidatos[0].periodo === candidatos[1].periodo) return;
            untracked(() => this.seleccionarRegistroSimulador(candidatos[0].id));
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
    readonly presupuestoSimuladorKey = signal('');
    readonly relacionConfirmada = signal('');
    private clavePresupuesto(row: PresupuestoUnidades) {
        return JSON.stringify([row.anio, row.escenario, row.vendedor, row.razon_social, row.sku]);
    }
    readonly opcionesPresupuestoSimulador = computed(() => this.t.presupuestos().map((row) => ({
        key: this.clavePresupuesto(row),
        texto: `${row.anio} · ${row.escenario} · ${row.sku} · ${row.razon_social} · ${row.vendedor}`,
    })));
    readonly textosPresupuestoSimulador = computed(() => this.opcionesPresupuestoSimulador().map((row) => row.texto));
    readonly textoPresupuestoSimulador = computed(() =>
        this.opcionesPresupuestoSimulador().find((row) => row.key === this.presupuestoSimuladorKey())?.texto ?? '',
    );
    readonly presupuestoSimulador = computed(() =>
        this.t.presupuestos().find((row) => this.clavePresupuesto(row) === this.presupuestoSimuladorKey()) ?? null,
    );
    readonly mesesPresupuesto = computed(() => {
        const unidades = this.presupuestoSimulador()?.unidades ?? 0;
        const nombres = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
        return nombres.map((nombre, index) => {
            const avance = (index + 1) / 12;
            const alto = unidades > 0 ? avance * 160 : 0;
            return { nombre, acumulado: unidades * avance, x: 65 + index * 47, y: 205 - alto, alto };
        });
    });
    private normalizarNombre(value: string) {
        return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    }
    private normalizarCliente(value: string) {
        return this.normalizarNombre(value)
            .replace(/^corporacion /, '')
            .replace(/\b(c a|s a|sa)\b/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }
    private normalizarSku(value: string) {
        return this.normalizarNombre(value)
            .replace(/^(jugos y zumo|naranja jugo|naranja nectar) /, '');
    }
    private coincidePresupuestoPrecio(presupuesto: PresupuestoUnidades, precio: MaestroPrecio) {
        const cliente = this.normalizarCliente(presupuesto.razon_social);
        const clienteTarifario = this.normalizarCliente(precio.cliente);
        return this.normalizarNombre(presupuesto.vendedor) === this.normalizarNombre(precio.vendedor) &&
            (cliente === clienteTarifario ||
                (cliente === 'el rosado' && clienteTarifario.startsWith('el rosado '))) &&
            this.normalizarSku(presupuesto.sku) === this.normalizarSku(precio.producto) &&
            this.precioVigenteParaPresupuesto(precio, presupuesto);
    }
    private precioVigenteParaPresupuesto(precio: MaestroPrecio, presupuesto: PresupuestoUnidades) {
        const anioPrecio = Number(precio.periodo.slice(0, 4));
        return Number.isInteger(anioPrecio) && anioPrecio <= presupuesto.anio;
    }
    readonly puedeConfirmarRelacion = computed(() => {
        const presupuesto = this.presupuestoSimulador();
        const precio = this.registroSimulador();
        return !!presupuesto && !!precio &&
            this.normalizarNombre(presupuesto.vendedor) === this.normalizarNombre(precio.vendedor) &&
            this.precioVigenteParaPresupuesto(precio, presupuesto);
    });
    readonly candidatosPresupuesto = computed(() => {
        const presupuesto = this.presupuestoSimulador();
        return presupuesto
            ? this.opcionesSimulador()
                .filter((precio) => this.coincidePresupuestoPrecio(presupuesto, precio))
                .sort((a, b) => b.periodo.localeCompare(a.periodo, 'es'))
            : [];
    });
    readonly precioPresupuestoVerificado = computed(() => {
        const presupuesto = this.presupuestoSimulador();
        const precio = this.registroSimulador();
        if (!this.puedeConfirmarRelacion() || !presupuesto || !precio) return false;
        if (presupuesto.precio_id) return presupuesto.precio_id === precio.id;
        return (
            this.relacionConfirmada() === JSON.stringify([this.presupuestoSimuladorKey(), precio.id]) ||
            this.candidatosPresupuesto().some((row) => row.id === precio.id)
        );
    });
    readonly resumenPresupuesto = computed(() => {
        if (!this.precioPresupuestoVerificado()) return null;
        const precio = this.registroSimulador()!;
        if (precio.costo_sin_iva === null) return null;
        const datos = this.datosSimulador();
        if (!calcularRentabilidad(datos)) return null;
        const unidadesAnuales = datos.unidades * 12;
        return {
            ingreso: unidadesAnuales * datos.precio,
            costoProduccion: unidadesAnuales * datos.costoUnitario,
            utilidadOperativa: unidadesAnuales * (datos.precio - datos.costoUnitario) - 12 * datos.costosFijos,
        };
    });
    readonly opcionesSimulador = computed(() =>
        this.t.registros()
            .sort((a, b) =>
                a.producto.localeCompare(b.producto, 'es') ||
                a.cliente.localeCompare(b.cliente, 'es') ||
                a.periodo.localeCompare(b.periodo, 'es'),
            ),
    );
    readonly opcionesBuscadorSimulador = computed(() => {
        const repetidas = new Map<string, number>();
        return this.opcionesSimulador().map((r) => {
            const base = `${r.categoria ? `${r.categoria} · ` : ''}${r.producto} · ${r.cliente} · ${r.vendedor} · ${r.periodo}${r.costo_sin_iva === null ? ' · precio pendiente' : ''}`;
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
                ?.texto ?? (this.registroSimulador()
                    ? `${this.registroSimulador()!.producto} · ${this.registroSimulador()!.cliente} · ${this.registroSimulador()!.periodo} · precio pendiente`
                    : ''),
    );
    readonly registroSimulador = computed(() =>
        this.t.registros().find((r) => r.id === this.registroSimuladorId()) ?? null,
    );
    readonly datosSimulador = signal<DatosRentabilidad>({
        precio: 2.5,
        precioConsumidor: 0,
        costoUnitario: 0,
        unidades: 200,
        elasticidad: ELASTICIDAD_INICIAL,
        trasladoPvpPct: 100,
        costosFijos: 150,
    });
    readonly maxUnidadesSimulador = computed(() =>
        Math.max(1000, Math.ceil(this.datosSimulador().unidades / 1000) * 1000),
    );
    readonly resultadoSimulador = computed(() =>
        (this.presupuestoSimulador() && !this.precioPresupuestoVerificado()) ||
        (this.registroSimulador() &&
            this.registroSimulador()!.costo_sin_iva === null)
            ? null : calcularRentabilidad(this.datosSimulador()),
    );
    /** Cambio de precio (en %) que el usuario prueba con el deslizador. */
    readonly cambioPrueba = signal(0);
    readonly rangoPrueba = RANGO_PRUEBA;
    readonly nivelesSensibilidad = NIVELES_SENSIBILIDAD;
    readonly graficoSimulador = computed(() =>
        crearGraficoRentabilidad(this.datosSimulador(), this.resultadoSimulador(), this.cambioPrueba()),
    );
    readonly pruebaSimulador = computed(() =>
        this.resultadoSimulador()?.escenarios.length
            ? simularCambio(this.datosSimulador(), this.cambioPrueba(), this.resultadoSimulador()!.gananciaActual)
            : null,
    );
    /** Ej.: con elasticidad 2, si el PVP sube 10% se venden ~17% menos jugos. */
    readonly caidaVentasPct = computed(() => Math.abs(cambioUnidadesPct(this.datosSimulador().elasticidad)));
    readonly nivelSensibilidad = computed(() =>
        NIVELES_SENSIBILIDAD.find((nivel) => nivel.elasticidad === this.datosSimulador().elasticidad)?.etiqueta ?? 'Personalizado',
    );
    explicacionSinPrediccion(motivo: MotivoSinPrediccion | null) {
        switch (motivo) {
            case 'sin-pvp': return 'Para estimar qué pasa al cambiar el precio hace falta el PVP al consumidor.';
            case 'sin-demanda': return 'Para estimar qué pasa al cambiar el precio hacen falta jugos vendidos al mes mayores que cero.';
            case 'sin-costo': return 'Ingresa el costo de producción unitario para comparar precios: sin él la utilidad no es real.';
            default: return '';
        }
    }
    cambioPorcentual(valor: number) {
        return `${valor > 0 ? '+' : ''}${this.numero(Math.round(valor * 10) / 10)}%`;
    }
    dineroConSigno(valor: number) {
        return `${valor > 0.005 ? '+' : ''}${this.dinero(valor)}`;
    }
    unidadesEnteras(valor: number) {
        return Math.round(valor).toLocaleString('es-EC');
    }
    seleccionarTextoPresupuesto(texto: string) {
        this.relacionConfirmada.set('');
        const key = this.opcionesPresupuestoSimulador().find((row) => row.texto === texto)?.key ?? '';
        this.presupuestoSimuladorKey.set(key);
        const presupuesto = this.presupuestoSimulador();
        if (!presupuesto) {
            const precio = this.registroSimulador();
            this.datosSimulador.update((datos) => ({
                ...datos,
                unidades: 200,
                precio: precio?.costo_sin_iva ?? 2.5,
                precioConsumidor: precio?.pvp_sin_iva ?? 0,
                costoUnitario: 0,
                elasticidad: ELASTICIDAD_INICIAL,
                trasladoPvpPct: 100,
            }));
            return;
        }
        this.registroSimuladorId.set('');
        if (presupuesto.precio_id) {
            const guardado = this.t.registros().find((row) => row.id === presupuesto.precio_id);
            if (guardado) this.aplicarPrecioSimulador(guardado);
            this.datosSimulador.update((datos) => ({
                ...datos,
                unidades: presupuesto.unidades / 12,
                precio: guardado?.costo_sin_iva ?? 0,
                precioConsumidor: guardado?.pvp_sin_iva ?? 0,
                costoUnitario: 0,
                elasticidad: ELASTICIDAD_INICIAL,
                trasladoPvpPct: 100,
            }));
            return;
        }
        const matches = this.candidatosPresupuesto();
        if (matches.length && (matches.length === 1 || matches[0].periodo !== matches[1].periodo))
            this.registroSimuladorId.set(matches[0].id);
        this.datosSimulador.update((datos) => ({
            ...datos,
            unidades: presupuesto.unidades / 12,
            precio: this.registroSimuladorId() ? matches[0].costo_sin_iva ?? 0 : 0,
            precioConsumidor: this.registroSimuladorId() ? matches[0].pvp_sin_iva ?? 0 : 0,
            costoUnitario: 0,
            elasticidad: ELASTICIDAD_INICIAL,
            trasladoPvpPct: 100,
        }));
    }
    confirmarRelacion() {
        if (!this.puedeConfirmarRelacion()) return;
        this.relacionConfirmada.set(JSON.stringify([this.presupuestoSimuladorKey(), this.registroSimuladorId()]));
    }
    seleccionarTextoSimulador(texto: string) {
        const id = this.opcionesBuscadorSimulador().find((opcion) => opcion.texto === texto)?.id ?? '';
        this.seleccionarRegistroSimulador(id);
    }
    seleccionarRegistroSimulador(id: string) {
        this.relacionConfirmada.set('');
        const row = this.opcionesSimulador().find((r) => r.id === id);
        if (row) {
            this.aplicarPrecioSimulador(row);
        } else {
            this.registroSimuladorId.set('');
            this.datosSimulador.update((datos) => ({
                ...datos,
                precio: this.presupuestoSimulador() ? 0 : 2.5,
                precioConsumidor: 0,
                costoUnitario: 0,
                elasticidad: ELASTICIDAD_INICIAL,
                trasladoPvpPct: 100,
            }));
        }
    }
    private aplicarPrecioSimulador(row: MaestroPrecio) {
        this.registroSimuladorId.set(row.id);
        this.datosSimulador.update((datos) => ({
            ...datos,
            precio: row.costo_sin_iva ?? 0,
            precioConsumidor: row.pvp_sin_iva ?? 0,
            costoUnitario: 0,
            elasticidad: ELASTICIDAD_INICIAL,
            trasladoPvpPct: 100,
        }));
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
        if ((!this.resultadoSimulador() && !this.presupuestoSimulador()) || this.preparandoImpresion()) return;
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
