import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { Supabase } from './services/supabase';
import { AuthService } from './services/auth.service';
import { TarifarioService, MaestroPrecio } from './services/tarifario.service';
import { signal } from '@angular/core';

describe('App', () => {
  const estado = signal<'sesion' | 'sin-sesion'>('sesion');
  beforeEach(async () => {
    estado.set('sesion');
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [{ provide: AuthService, useValue: {
        estado, autenticado: () => estado() === 'sesion', esAdmin: () => false,
        correo: () => 'usuario@ejemplo.com',
        inicializar: async () => {}, salir: async () => estado.set('sin-sesion'),
      } }, { provide: Supabase, useValue: { client: {
        auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
        from: () => {
          const query = { select: () => query, eq: () => query, order: () => query,
            range: () => query, returns: async () => ({ data: [], error: null }) };
          return query;
        }
      } } }],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render title', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('Maestro Lista de Precios Clientes');
  });

  it('muestra el ingreso y oculta el tarifario al cerrar sesión', async () => {
    estado.set('sin-sesion');
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('#login-title')?.textContent).toContain('Iniciar sesión');
    expect(compiled.textContent).not.toContain('Maestro Lista de Precios Clientes');
  });
  it('carga el presupuesto y usa el precio vigente más reciente para el año presupuestado', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const app = fixture.componentInstance;
    const tarifario = TestBed.inject(TarifarioService);
    const precio: MaestroPrecio = {
      id: 'precio-1', cliente_id: 'cliente-1', producto_id: 'producto-1', vendedor_id: 'vendedor-1',
      cliente: 'Atimasa Sa', producto: 'Jugos y Zumo De Coco Jucy 355 Ml', vendedor: 'TATIANA QUIROZ',
      cod_barra: null, periodo: '2027', pvp_sin_iva: 2, pvp_con_iva: null,
      descuento_pct: null, costo_sin_iva: 1, costo_con_iva: null,
      precio_afiliado_antes_iva: null, precio_afiliado_mas_iva: null,
      activo: true, cliente_activo: true, producto_activo: true, vendedor_activo: true,
      created_at: '', updated_at: '',
    };
    tarifario.registros.set([precio]);
    tarifario.presupuestos.set([{
      anio: 2027, escenario: 'Realista', vendedor: 'TATIANA QUIROZ',
      razon_social: 'Atimasa Sa', categoria: 'Jugos y Zumo',
      sku: 'Jugos y Zumo De Coco Jucy 355 Ml', unidades: 31312,
    }]);
    app.seleccionarTextoPresupuesto(app.textosPresupuestoSimulador()[0]);
    expect(app.datosSimulador().unidades).toBeCloseTo(31312 / 12);
    expect(app.datosSimulador().precioConsumidor).toBe(2);
    expect(app.datosSimulador().elasticidad).toBe(2);
    expect(app.datosSimulador().trasladoPvpPct).toBe(100);
    expect(app.registroSimuladorId()).toBe('precio-1');
    expect(app.precioPresupuestoVerificado()).toBe(true);
    expect(app.datosSimulador().precio).toBe(1);
    expect(app.datosSimulador().costoUnitario).toBe(0);
    expect(app.pruebaSimulador()).toBeNull();
    expect(app.resultadoSimulador()?.motivoSinPrediccion).toBe('sin-costo');
    expect(app.nivelSensibilidad()).toBe('Normal');
    expect(app.resumenPresupuesto()?.ingreso).toBe(31312);
    expect(app.resumenPresupuesto()?.utilidadOperativa).toBe(31312 - 12 * 150);
    app.actualizarSimulador('costoUnitario', 0.6);
    expect(app.resultadoSimulador()?.gananciaActual).toBeCloseTo((1 - 0.6) * (31312 / 12) - 150);
    expect(app.resumenPresupuesto()?.costoProduccion).toBeCloseTo(31312 * 0.6);
    expect(app.resultadoSimulador()?.mejor?.cambioPct).toBe(20);
    app.cambioPrueba.set(20);
    expect(app.pruebaSimulador()?.precio).toBeCloseTo(1.2);
    expect(app.pruebaSimulador()?.pvp).toBeCloseTo(2.4);
    app.actualizarSimulador('elasticidad', 3);
    expect(app.nivelSensibilidad()).toBe('Mucho');
    app.actualizarSimulador('elasticidad', 2);
    expect(app.graficoSimulador()?.actual.x).toBeGreaterThan(100);
    tarifario.registros.set([{ ...precio, pvp_sin_iva: null }]);
    app.seleccionarRegistroSimulador('precio-1');
    expect(app.resultadoSimulador()).not.toBeNull();
    expect(app.datosSimulador().precioConsumidor).toBe(0);
    expect(app.graficoSimulador()).toBeNull();
    tarifario.registros.set([{ ...precio, periodo: '2026' }]);
    app.seleccionarTextoPresupuesto(app.textosPresupuestoSimulador()[0]);
    expect(app.registroSimuladorId()).toBe('precio-1');
    expect(app.precioPresupuestoVerificado()).toBe(true);
    tarifario.registros.set([{ ...precio, periodo: '2028' }]);
    app.seleccionarTextoPresupuesto(app.textosPresupuestoSimulador()[0]);
    expect(app.registroSimuladorId()).toBe('');
    expect(app.datosSimulador().precio).toBe(0);
    app.seccion.set('simulador');
    fixture.detectChanges();
    const grafico = fixture.nativeElement.querySelector('section[aria-label="Gráfico del presupuesto acumulado"]') as HTMLElement;
    expect(grafico).toBeTruthy();
    expect(grafico.querySelectorAll('rect.budget-bar').length).toBe(12);
    expect((fixture.nativeElement.querySelector('.print-button') as HTMLButtonElement).disabled).toBe(false);
  });
  it('relaciona el SKU y El Rosado aunque el CSV y el tarifario usen nombres distintos', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const app = fixture.componentInstance;
    const tarifario = TestBed.inject(TarifarioService);
    tarifario.presupuestos.set([{
      anio: 2027, escenario: 'Realista', vendedor: 'DIGNA SALTOS',
      razon_social: 'Corporacion El Rosado', categoria: 'Jugos y Zumo',
      sku: 'Jugos y Zumo Arandano Jucy 355 Ml', unidades: 6483,
    }]);
    tarifario.registros.set([{
      id: 'precio-2', cliente_id: 'c2', producto_id: 'p2', vendedor_id: 'v2',
      cliente: 'EL ROSADO - COMISARIATO', producto: 'Arándano Jucy 355 Ml', vendedor: 'DIGNA SALTOS',
      cod_barra: null, periodo: '2026-11', pvp_sin_iva: 2, pvp_con_iva: null,
      descuento_pct: null, costo_sin_iva: 1, costo_con_iva: null,
      precio_afiliado_antes_iva: null, precio_afiliado_mas_iva: null,
      activo: true, cliente_activo: true, producto_activo: true, vendedor_activo: true,
      created_at: '', updated_at: '',
    }]);
    app.seleccionarTextoPresupuesto(app.textosPresupuestoSimulador()[0]);
    expect(app.registroSimuladorId()).toBe('precio-2');
    expect(app.puedeConfirmarRelacion()).toBe(true);
    expect(app.precioPresupuestoVerificado()).toBe(true);
    expect(app.resumenPresupuesto()?.ingreso).toBe(6483);
    expect(app.resultadoSimulador()).not.toBeNull();
    app.seccion.set('simulador');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.budget-correlation.is-linked')?.textContent)
      .toContain('Arándano Jucy 355 Ml');
  });
  it('usa el precio_id guardado aunque los importes aún estén vacíos', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const app = fixture.componentInstance;
    const tarifario = TestBed.inject(TarifarioService);
    tarifario.presupuestos.set([{
      anio: 2027, escenario: 'Realista', vendedor: 'TATIANA QUIROZ',
      razon_social: 'Atimasa Sa', categoria: 'Naranja',
      sku: 'Naranja Jugo - Original Jucy 1000 Ml', unidades: 3536,
      precio_id: 'precio-sin-importes',
    }]);
    tarifario.registros.set([{
      id: 'precio-sin-importes', cliente_id: 'c1', producto_id: 'p1', vendedor_id: 'v1',
      cliente: 'ATIMASA', producto: 'NARANJA 1000 ML', vendedor: 'TATIANA QUIROZ',
      cod_barra: null, periodo: '2026-11', pvp_sin_iva: null, pvp_con_iva: null,
      descuento_pct: null, costo_sin_iva: null, costo_con_iva: null,
      precio_afiliado_antes_iva: null, precio_afiliado_mas_iva: null,
      activo: true, cliente_activo: true, producto_activo: true, vendedor_activo: true,
      created_at: '', updated_at: '',
    }]);
    app.seleccionarTextoPresupuesto(app.textosPresupuestoSimulador()[0]);
    expect(app.registroSimuladorId()).toBe('precio-sin-importes');
    expect(app.textosBuscadorSimulador().some((texto) => texto.includes('NARANJA 1000 ML') && texto.includes('precio pendiente'))).toBe(true);
    expect(app.precioPresupuestoVerificado()).toBe(true);
    expect(app.resumenPresupuesto()).toBeNull();
    expect(app.resultadoSimulador()).toBeNull();
  });
});
