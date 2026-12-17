import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PoPageModule } from '@po-ui/ng-components';

import { AuthService } from '../../core/auth.service';
import { Permissao } from '../../core/models';

interface Atalho {
  titulo: string;
  icone: string;
  texto: string;
  link: string;
  permissoes: Permissao[];
}

@Component({
  selector: 'app-inicio',
  imports: [PoPageModule, RouterLink],
  template: `
    <po-page-default [p-title]="saudacao()">
      <nav class="modulos" aria-label="Módulos">
        @for (a of atalhos(); track a.link) {
          <a class="modulo" [routerLink]="a.link">
            <span class="modulo__icone"><i [class]="a.icone" aria-hidden="true"></i></span>
            <span class="modulo__titulo">{{ a.titulo }}</span>
            <span class="modulo__texto">{{ a.texto }}</span>
          </a>
        } @empty {
          <p>Seu perfil ainda não tem módulos liberados.</p>
        }
      </nav>

      @if (usuario(); as u) {
        <section class="pq-cartao acesso">
          <h2>Seu acesso</h2>
          <dl>
            <div>
              <dt>Usuário</dt>
              <dd>{{ u.login }}</dd>
            </div>
            <div>
              <dt>Perfil</dt>
              <dd>{{ u.perfilDescricao }}</dd>
            </div>
            <div>
              <dt>Filiais</dt>
              <dd>{{ u.todasFiliais ? 'Todas' : u.filiais.join(', ') }}</dd>
            </div>
          </dl>
        </section>
      }
    </po-page-default>
  `,
  styles: `
    .modulos {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 380px));
      gap: 16px;
      margin-bottom: 24px;
    }
    .modulo {
      display: grid;
      align-content: start;
      gap: 8px;
      padding: 24px;
      background: var(--pq-superficie);
      border: 1px solid var(--pq-linha);
      border-radius: var(--pq-raio);
      box-shadow: var(--pq-sombra);
      color: inherit;
      text-decoration: none;
      transition:
        border-color 0.15s,
        background-color 0.15s;
    }
    .modulo:hover {
      border-color: var(--pq-folha);
      background: var(--pq-limao-sutil);
    }
    .modulo:focus-visible {
      outline: 3px solid var(--pq-folha);
      outline-offset: 2px;
    }
    .modulo__icone {
      display: grid;
      place-items: center;
      width: 48px;
      height: 48px;
      margin-bottom: 8px;
      border-radius: 50%;
      background: var(--pq-limao);
      color: var(--pq-musgo-escuro);
      font-size: 24px;
    }
    .modulo__titulo {
      font-size: 1.125rem;
      font-weight: 600;
      color: var(--pq-musgo);
    }
    .modulo__texto {
      line-height: 1.5;
      color: var(--pq-grafite);
    }
    .acesso {
      max-width: 776px;
    }
    .acesso h2 {
      margin: 0 0 12px;
      font-size: 1rem;
      color: var(--pq-musgo);
    }
    .acesso dl {
      display: flex;
      flex-wrap: wrap;
      gap: 16px 48px;
      margin: 0;
    }
    .acesso dt {
      font-size: 0.8125rem;
      color: var(--pq-grafite);
    }
    .acesso dd {
      margin: 2px 0 0;
      font-weight: 600;
    }
  `,
})
export class Inicio {
  private readonly auth = inject(AuthService);
  readonly usuario = this.auth.usuario;

  private readonly todos: Atalho[] = [
    {
      titulo: 'Funcionários',
      icone: 'an an-identification-card',
      texto: 'Busca de funcionários por nome, matrícula e filial.',
      link: '/funcionarios',
      permissoes: ['FUNC_VER', 'DOC_VER'],
    },
    {
      titulo: 'Solicitação de compra',
      icone: 'an an-shopping-cart',
      texto: 'Pedido de produtos ao setor de Compras, por filial e centro de custo.',
      link: '/solicitacao-compra',
      permissoes: ['SC_INCLUIR'],
    },
    {
      titulo: 'Acompanhar solicitações',
      icone: 'an an-list-magnifying-glass',
      texto: 'Situação das solicitações de compra, do pedido até a entrega.',
      link: '/solicitacoes-compra',
      permissoes: ['SC_VER', 'SC_VER_PROPRIAS'],
    },
    {
      titulo: 'Usuários do portal',
      icone: 'an an-users',
      texto: 'Cadastro de usuários, perfis, filiais, reset de senha e desbloqueio.',
      link: '/usuarios',
      permissoes: ['ADM_USUARIOS'],
    },
  ];

  readonly atalhos = computed(() => {
    const perms = this.auth.usuario()?.permissoes ?? [];
    return this.todos.filter((a) => a.permissoes.some((p) => perms.includes(p)));
  });

  readonly saudacao = computed(() => {
    const nome = (this.auth.usuario()?.nome ?? '').split(' ')[0];
    return nome ? `Olá, ${nome}` : 'Bem-vindo';
  });
}
