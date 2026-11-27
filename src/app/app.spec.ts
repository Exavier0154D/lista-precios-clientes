import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { Supabase } from './services/supabase';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [{ provide: Supabase, useValue: { client: {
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
});
