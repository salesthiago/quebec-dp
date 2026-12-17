import { Routes } from '@angular/router';

import { anonimoGuard, authGuard, permissaoGuard } from './core/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [anonimoGuard],
    loadComponent: () => import('./pages/login/login').then((m) => m.Login),
  },
  {
    path: '',
    canActivate: [authGuard],
    canActivateChild: [authGuard],
    loadComponent: () => import('./layout/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'inicio' },
      {
        path: 'inicio',
        loadComponent: () => import('./pages/inicio/inicio').then((m) => m.Inicio),
      },
      {
        path: 'trocar-senha',
        loadComponent: () => import('./pages/trocar-senha/trocar-senha').then((m) => m.TrocarSenha),
      },
      {
        path: 'funcionarios',
        canActivate: [permissaoGuard('FUNC_VER', 'DOC_VER')],
        loadComponent: () =>
          import('./pages/funcionarios/funcionarios').then((m) => m.Funcionarios),
      },
      {
        path: 'funcionarios/:filial/:matricula',
        canActivate: [permissaoGuard('DOC_VER')],
        loadComponent: () => import('./pages/documentos/documentos').then((m) => m.Documentos),
      },
      {
        path: 'funcionarios/:filial/:matricula/holerites',
        canActivate: [permissaoGuard('FUNC_HOLERITE')],
        loadComponent: () => import('./pages/holerites/holerites').then((m) => m.Holerites),
      },
      {
        path: 'solicitacao-compra',
        canActivate: [permissaoGuard('SC_INCLUIR')],
        loadComponent: () =>
          import('./pages/solicitacao-compra/solicitacao-compra').then((m) => m.SolicitacaoCompra),
      },
      {
        path: 'solicitacoes-compra',
        canActivate: [permissaoGuard('SC_VER', 'SC_VER_PROPRIAS')],
        loadComponent: () =>
          import('./pages/solicitacoes-compra/solicitacoes-compra').then(
            (m) => m.SolicitacoesCompra,
          ),
      },
      {
        path: 'usuarios',
        canActivate: [permissaoGuard('ADM_USUARIOS')],
        loadComponent: () => import('./pages/usuarios/usuarios').then((m) => m.Usuarios),
      },
      {
        path: 'usuarios/perfis',
        canActivate: [permissaoGuard('ADM_USUARIOS')],
        loadComponent: () => import('./pages/perfis/perfis').then((m) => m.Perfis),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
