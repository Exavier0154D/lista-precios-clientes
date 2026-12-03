import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from './services/auth.service';

@Component({
    selector: 'app-login',
    standalone: true,
    imports: [FormsModule],
    template: `
        <main class="login-page">
            <section class="login-card" aria-labelledby="login-title">
                <img src="healthy-drinks-logo.png" alt="Healthy Drinks" />
                @if (auth.estado() === 'cargando') {
                    <p role="status">Comprobando la sesión…</p>
                } @else {
                    <p class="login-eyebrow">ACCESO AL SISTEMA</p>
                    <h1 id="login-title">Iniciar sesión</h1>
                    <p>Ingresa con tu cuenta para consultar el tarifario y el simulador.</p>
                    <form (ngSubmit)="ingresar()">
                        <label for="login-email">Correo electrónico</label>
                        <input id="login-email" name="email" type="email" autocomplete="username"
                            [(ngModel)]="correo" required [disabled]="enviando()" />
                        <label for="login-password">Contraseña</label>
                        <input id="login-password" name="password" type="password"
                            autocomplete="current-password" [(ngModel)]="contrasena"
                            required [disabled]="enviando()" />
                        @if (error()) { <p class="login-error" role="alert">{{ error() }}</p> }
                        <button type="submit" [disabled]="enviando()">
                            {{ enviando() ? 'Ingresando…' : 'Ingresar' }}
                        </button>
                    </form>
                }
            </section>
        </main>
    `,
    styleUrl: './login.css',
})
export class Login {
    readonly auth = inject(AuthService);
    readonly enviando = signal(false);
    readonly error = signal('');
    correo = '';
    contrasena = '';

    async ingresar() {
        if (this.enviando()) return;
        this.error.set('');
        this.enviando.set(true);
        try {
            await this.auth.ingresar(this.correo, this.contrasena);
            this.contrasena = '';
        } catch (error) {
            this.error.set(error instanceof Error ? error.message : 'No se pudo iniciar sesión.');
        } finally {
            this.enviando.set(false);
        }
    }
}
