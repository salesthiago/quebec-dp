import { Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { PoPageModule, PoWidgetModule } from '@po-ui/ng-components';

import { AuthService } from '../../core/auth.service';
import { Permissao } from '../../core/models';

interface Atalho {
  titulo: string;
  texto: string;
  link: string;
  permissao: Permissao;
}

@Component({
  selector: 'app-inicio',
  imports: [PoPageModule, PoWidgetModule],
  template: `
    <po-page-default [p-title]="saudacao()">
      <div class="po-row">
        @for (a of atalhos(); track a.link) {
          <po-widget
            class="po-md-6 po-lg-4"
            [p-title]="a.titulo"
            p-primary-label="Abrir"
            (p-primary-action)="abrir(a.link)"
          >
            <p>{{ a.texto }}</p>
          </po-widget>
        } @empty {
          <p class="po-md-12">Seu perfil ainda não tem módulos liberados.</p>
        }
      </div>
    </po-page-default>
  `,
})
export class Inicio {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  private readonly todos: Atalho[] = [
    {
      titulo: 'Funcionários',
      texto: 'Busca de funcionários por nome, matrícula, CPF e filial.',
      link: '/funcionarios',
      permissao: 'FUNC_VER',
    },
    {
      titulo: 'Usuários do portal',
      texto: 'Cadastro de usuários, perfis, filiais, reset de senha e desbloqueio.',
      link: '/usuarios',
      permissao: 'ADM_USUARIOS',
    },
  ];

  readonly atalhos = computed(() => {
    const perms = this.auth.usuario()?.permissoes ?? [];
    return this.todos.filter((a) => perms.includes(a.permissao));
  });

  readonly saudacao = computed(() => {
    const nome = (this.auth.usuario()?.nome ?? '').split(' ')[0];
    return nome ? `Olá, ${nome}` : 'Bem-vindo';
  });

  abrir(link: string): void {
    this.router.navigate([link]);
  }
}
