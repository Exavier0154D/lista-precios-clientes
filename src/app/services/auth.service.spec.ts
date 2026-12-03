import { TestBed } from '@angular/core/testing';
import type { Session } from '@supabase/supabase-js';
import { AuthService } from './auth.service';
import { Supabase } from './supabase';

describe('AuthService', () => {
    let service: AuthService;
    let change: (event: string, session: Session | null) => void;
    const session = { user: { email: 'usuario@ejemplo.com', is_anonymous: false } } as Session;
    const signInWithPassword = vi.fn();
    const signOut = vi.fn();
    const getSession = vi.fn();

    beforeEach(() => {
        signInWithPassword.mockReset();
        signOut.mockReset();
        getSession.mockReset();
        getSession.mockResolvedValue({ data: { session: null }, error: null });
        TestBed.configureTestingModule({
            providers: [{
                provide: Supabase,
                useValue: { client: { auth: {
                    onAuthStateChange: (callback: typeof change) => {
                        change = callback;
                        return { data: { subscription: { unsubscribe() {} } } };
                    },
                    getSession, signInWithPassword, signOut,
                } } },
            }],
        });
        service = TestBed.inject(AuthService);
    });

    it('mantiene el sistema cerrado hasta comprobar la sesión', async () => {
        expect(service.estado()).toBe('cargando');
        await service.inicializar();
        expect(service.autenticado()).toBe(false);
        change('SIGNED_IN', session);
        expect(service.autenticado()).toBe(true);
        expect(service.correo()).toBe('usuario@ejemplo.com');
        change('SIGNED_OUT', null);
        expect(service.autenticado()).toBe(false);
    });

    it('inicia y cierra una sesión local con correo y contraseña', async () => {
        signInWithPassword.mockResolvedValue({ data: { session, user: session.user }, error: null });
        signOut.mockResolvedValue({ error: null });
        await service.ingresar(' usuario@ejemplo.com ', 'secreto');
        expect(signInWithPassword).toHaveBeenCalledWith({
            email: 'usuario@ejemplo.com', password: 'secreto',
        });
        expect(service.autenticado()).toBe(true);
        await service.salir();
        expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
        expect(service.autenticado()).toBe(false);
    });
    it('reserva el permiso de borrado para el correo administrador autenticado', () => {
        change('SIGNED_IN', session);
        expect(service.esAdmin()).toBe(false);
        change('SIGNED_IN', {
            user: { email: 'XavierABarriga2110@gmail.com', is_anonymous: false },
        } as Session);
        expect(service.esAdmin()).toBe(true);
        change('SIGNED_OUT', null);
        expect(service.esAdmin()).toBe(false);
    });
});
