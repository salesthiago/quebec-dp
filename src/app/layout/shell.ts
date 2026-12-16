import { Component, computed, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import {
  PoMenuItem,
  PoMenuModule,
  PoToolbarAction,
  PoToolbarModule,
  PoToolbarProfile,
} from '@po-ui/ng-components';

import { AuthService } from '../core/auth.service';
import { Permissao } from '../core/models';

interface ItemMenu extends PoMenuItem {
  permissao?: Permissao;
}

/** Estrutura das telas logadas: barra superior, menu lateral e conteúdo. */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, PoToolbarModule, PoMenuModule],
  template: `
    <div class="po-wrapper">
      <po-toolbar
        p-title="Portal Quebec"
        [p-profile]="perfil()"
        [p-profile-actions]="acoesPerfil"
      />
      <po-menu
        [p-menus]="menus()"
        [p-filter]="false"
        p-logo="marca/quebec-ambiental.png"
        p-short-logo="marca/simbolo.png"
        p-logo-alt="Quebec Ambiental"
      />
      <router-outlet />
    </div>
  `,
})
export class Shell {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  // Novos módulos: inclua aqui com a permissão que libera o item
  private readonly todosMenus: ItemMenu[] = [
    { label: 'Início', icon: 'an an-house', shortLabel: 'Início', link: '/inicio' },
    {
      label: 'Funcionários',
      icon: 'an an-identification-card',
      shortLabel: 'Func.',
      link: '/funcionarios',
      permissao: 'FUNC_VER',
    },
    {
      label: 'Solicitação de compra',
      icon: 'an an-shopping-cart',
      shortLabel: 'Compras',
      link: '/solicitacao-compra',
      permissao: 'SC_INCLUIR',
    },
    {
      label: 'Usuários do portal',
      icon: 'an an-users',
      shortLabel: 'Usuários',
      subItems: [
        { label: 'Usuários', link: '/usuarios' },
        { label: 'Perfis', link: '/usuarios/perfis' },
      ],
      permissao: 'ADM_USUARIOS',
    },
  ];

  readonly menus = computed<PoMenuItem[]>(() => {
    const u = this.auth.usuario();
    if (u?.trocarSenha) {
      return [
        { label: 'Trocar senha', icon: 'an an-key', shortLabel: 'Senha', link: '/trocar-senha' },
      ];
    }
    return this.todosMenus
      .filter((m) => !m.permissao || u?.permissoes.includes(m.permissao))
      .map(({ permissao: _p, ...item }) => item);
  });

  readonly perfil = computed<PoToolbarProfile>(() => {
    const u = this.auth.usuario();
    return { title: u?.nome ?? '', subtitle: u ? `${u.login} · ${u.perfilDescricao}` : '' };
  });

  readonly acoesPerfil: PoToolbarAction[] = [
    {
      label: 'Trocar senha',
      icon: 'an an-key',
      action: () => this.router.navigate(['/trocar-senha']),
    },
    {
      label: 'Sair',
      icon: 'an an-sign-out',
      type: 'danger',
      separator: true,
      action: () => this.auth.logout(),
    },
  ];
}
