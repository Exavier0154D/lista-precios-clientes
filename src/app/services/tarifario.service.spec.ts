import { TestBed } from '@angular/core/testing';
import { MaestroPrecio, TarifarioService, promedio } from './tarifario.service';
import { Supabase } from './supabase';
import { AuthService } from './auth.service';

const row = (patch: Partial<MaestroPrecio>): MaestroPrecio => ({
    id: '1',
    cliente_id: 'c1',
    producto_id: 'p1',
    vendedor_id: 'v1',
    cliente: 'Cliente A',
    producto: 'Limón',
    vendedor: 'Vendedor A',
    cod_barra: '0123456789012',
    periodo: '2026-11',
    pvp_sin_iva: null,
    pvp_con_iva: 5,
    costo_sin_iva: null,
    costo_con_iva: 3,
    precio_afiliado_antes_iva: null,
    precio_afiliado_mas_iva: null,
    descuento_pct: 20,
    activo: true,
    cliente_activo: true,
    producto_activo: true,
    vendedor_activo: true,
    created_at: '',
    updated_at: '',
    ...patch,
});

describe('TarifarioService', () => {
    let service: TarifarioService;
    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                { provide: AuthService, useValue: { autenticado: () => true, esAdmin: () => false } },
                {
                    provide: Supabase,
                    useValue: {
                        client: {
                            auth: {
                                onAuthStateChange: () => ({
                                    data: { subscription: { unsubscribe() {} } },
                                }),
                            },
                        },
                    },
                },
            ],
        });
        service = TestBed.inject(TarifarioService);
        service.registros.set([
            row({ categoria: 'Jugos y Zumo' }),
            row({
                id: '2',
                cliente_id: 'c2',
                cliente: 'Cliente B',
                vendedor: 'Vendedor B',
                descuento_pct: null,
                costo_con_iva: null,
            }),
            row({ id: '3', periodo: '2026-10' }),
        ]);
        service.filtrar({ periodo: '2026-11' });
    });
    it('excluye nulos sin descartar ceros en promedios', () => {
        expect(promedio([0, null, 20])).toBe(10);
        expect(promedio([null])).toBeNull();
        expect(service.kpis().descuento).toBe(20);
        expect(service.kpis().diferencia).toBe(2);
        expect(service.kpis().registros).toBe(2);
    });
    it('reinicia cliente al cambiar vendedor y acota sus opciones', () => {
        service.filtrar({ cliente: 'Cliente B' });
        service.filtrar({ vendedor: 'Vendedor A' });
        expect(service.filtros().cliente).toBe('');
        expect(service.clientes()).toEqual(['Cliente A']);
        expect(service.filtrados().length).toBe(1);
    });
    it('busca sin acentos y por código conservando ceros', () => {
        service.filtrar({ busqueda: 'limon' });
        expect(service.filtrados().length).toBe(2);
        service.filtrar({ busqueda: '012345' });
        expect(service.filtrados().length).toBe(2);
    });
    it('permite buscar por categoría cuando el producto la tiene', () => {
        service.filtrar({ busqueda: 'jugos y zumo' });
        expect(service.filtrados().map((r) => r.id)).toEqual(['1']);
    });
    it('bloquea la edición de cuentas sin permiso antes de llamar a la API', async () => {
        await expect(
            service.actualizar(row({}), {
                pvp_sin_iva: null,
                pvp_con_iva: 1,
                costo_sin_iva: null,
                costo_con_iva: null,
                descuento_pct: 0,
                precio_afiliado_antes_iva: null,
                precio_afiliado_mas_iva: null,
            }),
        ).rejects.toThrow('Solo el administrador');
    });
    it('bloquea el borrado antes de llamar a la API si la cuenta no es administradora', async () => {
        await expect(service.eliminar(row({}))).rejects.toThrow('Solo el administrador');
    });
});
