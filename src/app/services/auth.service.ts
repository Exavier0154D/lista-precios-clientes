import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import type { Session } from '@supabase/supabase-js';
import { Supabase } from './supabase';

@Injectable({ providedIn: 'root' })
export class AuthService {
    private readonly client = inject(Supabase).client;
    readonly estado = signal<'cargando' | 'sesion' | 'sin-sesion'>('cargando');
    readonly correo = signal('');
    readonly autenticado = computed(() => this.estado() === 'sesion');
    readonly esAdmin = computed(() =>
        this.autenticado() && this.correo().trim().toLowerCase() === 'xavierabarriga2110@gmail.com',
    );

    constructor() {
        const { data } = this.client.auth.onAuthStateChange((_event, session) => {
            this.actualizarSesion(session);
        });
        inject(DestroyRef).onDestroy(() => data.subscription.unsubscribe());
    }

    async inicializar() {
        try {
            const { data, error } = await this.client.auth.getSession();
            if (error) throw error;
            this.actualizarSesion(data.session);
        } catch {
            this.actualizarSesion(null);
        }
    }

    async ingresar(correo: string, contrasena: string) {
        const { data, error } = await this.client.auth.signInWithPassword({
            email: correo.trim(),
            password: contrasena,
        });
        if (error || !data.session || data.user?.is_anonymous) {
            throw new Error('No se pudo iniciar sesión. Revisa el correo y la contraseña.');
        }
        this.actualizarSesion(data.session);
    }

    async salir() {
        const { error } = await this.client.auth.signOut({ scope: 'local' });
        if (error) throw new Error('No se pudo cerrar sesión. Inténtalo nuevamente.');
        this.actualizarSesion(null);
    }

    private actualizarSesion(session: Session | null) {
        const usuario = session?.user;
        this.correo.set(usuario && !usuario.is_anonymous ? (usuario.email ?? '') : '');
        this.estado.set(usuario && !usuario.is_anonymous ? 'sesion' : 'sin-sesion');
    }
}
