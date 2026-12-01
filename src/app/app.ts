import { Component, computed, inject, signal, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SmartSelect } from './shared/smart-select';
import { TarifarioService, MaestroPrecio, CampoPrecio } from './services/tarifario.service';
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [FormsModule, SmartSelect],
  templateUrl: './app.html',
  styleUrls: ['./app.css', './app-motion.css', './app-layout.css', './app-print.css'],
})
export class App implements OnInit {
  readonly t = inject(TarifarioService);
  readonly vista = signal<'detalle' | 'resumen'>('detalle');
  readonly orden = signal<{ campo: keyof MaestroPrecio; asc: boolean }>({
    campo: 'vendedor',
    asc: true,
  });
  readonly editando = signal<string | null>(null);
  readonly guardando = signal(false);
  readonly aviso = signal('');
  readonly productoComparado = signal('');
  readonly preparandoImpresion = signal(false);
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
        a.vendedor.localeCompare(b.vendedor, 'es') || a.cliente.localeCompare(b.cliente, 'es'),
    );
  });
  async imprimir() {
    if (!this.filas().length || this.t.cargando() || this.preparandoImpresion()) return;
    this.preparandoImpresion.set(true);
    try {
      const logo = new Image();
      logo.src = 'healthy-drinks-logo.png';
      await logo.decode();
      await document.fonts.ready;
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
  };
  readonly campos: { key: CampoPrecio; label: string }[] = [
    { key: 'pvp_sin_iva', label: 'PVP SIN IVA' },
    { key: 'pvp_con_iva', label: 'PVP CON IVA' },
    { key: 'descuento_pct', label: 'DESCUENTO %' },
    { key: 'costo_sin_iva', label: 'COSTO' },
    { key: 'costo_con_iva', label: 'PRECIO' },
  ];
  readonly columnas: { key: keyof MaestroPrecio; label: string }[] = [
    { key: 'vendedor', label: 'Vendedor' },
    { key: 'cliente', label: 'Cliente' },
    { key: 'producto', label: 'PRODUCTO' },
    { key: 'cod_barra', label: 'CODIGO DE BARRAS' },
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
    void this.t.cargar();
  }
  ordenar(campo: keyof MaestroPrecio) {
    this.orden.update((o) => ({ campo, asc: o.campo === campo ? !o.asc : true }));
  }
  editar(row: MaestroPrecio) {
    this.aviso.set('');
    for (const { key } of this.campos) this.borrador[key] = row[key];
    this.editando.set(row.id);
  }
  async guardar(row: MaestroPrecio) {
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
  dinero(value: number | null) {
    return value === null
      ? '—'
      : new Intl.NumberFormat('es-EC', {
          style: 'currency',
          currency: 'USD',
          minimumFractionDigits: 2,
          maximumFractionDigits: 4,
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
