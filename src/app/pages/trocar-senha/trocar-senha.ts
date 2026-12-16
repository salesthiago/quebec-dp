import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  PoButtonModule,
  PoFieldModule,
  PoNotificationService,
  PoPageModule,
  PoButtonType,
} from '@po-ui/ng-components';

import { AuthService } from '../../core/auth.service';
import { validarSenha } from '../../core/senha';

@Component({
  selector: 'app-trocar-senha',
  imports: [FormsModule, PoPageModule, PoFieldModule, PoButtonModule],
  template: `
    <po-page-default p-title="Trocar senha">
      <section class="pq-cartao troca">
        @if (obrigatoria()) {
          <p class="troca__aviso">
            Você está usando uma senha provisória. Crie a sua senha para continuar.
          </p>
        }
        <form (ngSubmit)="salvar()">
          <po-password name="atual" p-label="Senha atual" p-required [(ngModel)]="atual" />
          <po-password
            name="nova"
            p-label="Nova senha"
            p-help="Mínimo de 8 caracteres, com letras e números"
            p-required
            [(ngModel)]="nova"
          />
          <po-password
            name="confirma"
            p-label="Confirme a nova senha"
            p-required
            [(ngModel)]="confirma"
          />

          @if (erro()) {
            <p class="pq-erro" role="alert">{{ erro() }}</p>
          }

          <div class="troca__acoes">
            <po-button
              p-label="Salvar"
              p-kind="primary"
              [p-type]="tipoSubmit"
              [p-loading]="salvando()"
            />
            @if (obrigatoria()) {
              <po-button p-label="Sair" p-kind="tertiary" (p-click)="auth.logout()" />
            }
          </div>
        </form>
      </section>
    </po-page-default>
  `,
  styles: `
    .troca {
      max-width: 480px;
    }
    .troca__aviso {
      margin: 0 0 20px;
      padding: 12px 16px;
      border-radius: var(--pq-raio-campo);
      background: var(--pq-limao-claro);
      color: var(--pq-musgo-escuro);
      line-height: 1.5;
    }
    .troca__acoes {
      display: flex;
      gap: 8px;
      margin-top: 12px;
    }
  `,
})
export class TrocarSenha {
  readonly tipoSubmit = PoButtonType.Submit;
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notificacao = inject(PoNotificationService);

  atual = '';
  nova = '';
  confirma = '';
  readonly salvando = signal(false);
  readonly erro = signal('');
  readonly obrigatoria = computed(() => !!this.auth.usuario()?.trocarSenha);

  salvar(): void {
    const login = this.auth.usuario()?.login ?? '';
    const problema = !this.atual
      ? 'Informe a senha atual'
      : validarSenha(this.nova, login) ||
        (this.nova !== this.confirma ? 'A confirmação não confere com a nova senha' : '') ||
        (this.nova === this.atual ? 'A nova senha deve ser diferente da atual' : '');
    this.erro.set(problema);
    if (problema) return;

    this.salvando.set(true);
    this.auth.trocarSenha(this.atual, this.nova).subscribe({
      next: () => {
        this.salvando.set(false);
        this.notificacao.success('Senha alterada com sucesso');
        this.router.navigate(['/']);
      },
      // a mensagem do servidor (ex.: senha atual incorreta) aparece pelo interceptor
      error: () => this.salvando.set(false),
    });
  }
}
