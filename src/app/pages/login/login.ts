import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { PoButtonModule, PoFieldModule, PoButtonType } from '@po-ui/ng-components';

import { AuthService } from '../../core/auth.service';
import { mensagemErro } from '../../core/senha';

@Component({
  selector: 'app-login',
  imports: [FormsModule, PoFieldModule, PoButtonModule],
  template: `
    <main class="login">
      <form class="login__card" (ngSubmit)="entrar()" #f="ngForm">
        <h1 class="login__titulo">Portal Quebec</h1>
        <p class="login__sub">Entre com o usuário do portal</p>

        <po-input
          name="login"
          p-label="Usuário"
          p-icon="an an-user"
          p-required
          p-auto-focus
          [p-show-required]="false"
          [(ngModel)]="login"
        />
        <po-password
          name="senha"
          p-label="Senha"
          p-required
          [p-show-required]="false"
          [(ngModel)]="senha"
        />

        @if (erro()) {
          <p class="login__erro" role="alert">{{ erro() }}</p>
        }

        <po-button
          p-label="Entrar"
          p-kind="primary"
          [p-type]="tipoSubmit"
          class="login__botao"
          [p-loading]="carregando()"
          [p-disabled]="!login.trim() || !senha"
        />
        <p class="login__ajuda">Esqueceu a senha? Peça ao administrador do portal para resetar.</p>
      </form>
    </main>
  `,
  styles: `
    .login {
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 16px;
      background: var(--color-neutral-light-10, #f2f4f5);
    }
    .login__card {
      width: 100%;
      max-width: 380px;
      background: var(--color-neutral-light-00, #fff);
      border-radius: 8px;
      padding: 32px 28px;
      box-shadow: 0 2px 12px rgb(0 0 0 / 8%);
    }
    .login__titulo {
      font-size: 24px;
      margin: 0 0 4px;
    }
    .login__sub {
      margin: 0 0 20px;
      color: var(--color-neutral-dark-70, #555);
    }
    .login__erro {
      color: var(--color-feedback-negative-base, #be3e37);
      margin: 4px 0 12px;
    }
    .login__botao {
      display: block;
      margin-top: 8px;
    }
    .login__botao ::ng-deep button {
      width: 100%;
    }
    .login__ajuda {
      margin-top: 16px;
      font-size: 12px;
      color: var(--color-neutral-dark-70, #555);
    }
  `,
})
export class Login {
  readonly tipoSubmit = PoButtonType.Submit;
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  login = '';
  senha = '';
  readonly carregando = signal(false);
  readonly erro = signal('');

  entrar(): void {
    if (!this.login.trim() || !this.senha || this.carregando()) return;
    this.erro.set('');
    this.carregando.set(true);
    this.auth.login(this.login.trim().toLowerCase(), this.senha).subscribe({
      next: (u) => {
        this.carregando.set(false);
        this.router.navigate([u.trocarSenha ? '/trocar-senha' : '/']);
      },
      error: (err) => {
        this.carregando.set(false);
        this.senha = '';
        this.erro.set(mensagemErro(err, 'Não foi possível entrar'));
      },
    });
  }
}
