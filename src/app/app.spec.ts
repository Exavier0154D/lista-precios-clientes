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
});
