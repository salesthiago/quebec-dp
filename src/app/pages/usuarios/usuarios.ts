import { DatePipe } from '@angular/common';
import { Component, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  PoButtonModule,
  PoFieldModule,
  PoModalAction,
  PoModalComponent,
  PoModalModule,
  PoMultiselectOption,
  PoNotificationService,
  PoPageAction,
  PoPageModule,
  PoSelectOption,
  PoTableAction,
  PoTableColumn,
  PoTableModule,
  PoTagModule,
} from '@po-ui/ng-components';
import { forkJoin } from 'rxjs';

import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Filial, NOMES_PERMISSAO, Perfil, Usuario, UsuarioForm } from '../../core/models';
import { gerarSenhaProvisoria, validarSenha } from '../../core/senha';

interface LinhaUsuario extends Usuario {
  status: string;
  filiaisTexto: string;
  ultimoAcessoTexto: string;
}

const LOGIN_VALIDO = /^[a-z0-9._-]{3,25}$/;

/** Cadastro de usuários do portal (perfil com ADM_USUARIOS). */
@Component({
  selector: 'app-usuarios',
  imports: [
    FormsModule,
    PoPageModule,
    PoTableModule,
    PoModalModule,
    PoFieldModule,
    PoButtonModule,
    PoTagModule,
  ],
  providers: [DatePipe],
  template: `
    <po-page-default p-title="Usuários do portal" [p-actions]="acoesPagina">
      <section class="pq-cartao">
        <po-table
          [p-columns]="colunas"
          [p-items]="linhas()"
          [p-actions]="acoesLinha"
          [p-loading]="carregando()"
          [p-hide-columns-manager]="true"
        />
      </section>
    </po-page-default>

    <!-- Inclusão / alteração -->
    <po-modal
      #modalUsuario
      [p-title]="editando() ? 'Alterar usuário' : 'Novo usuário'"
      p-size="lg"
      [p-primary-action]="salvarAcao"
      [p-secondary-action]="cancelarAcao"
      [p-click-out]="false"
    >
      <form class="po-row">
        <po-input
          class="po-md-4"
          name="login"
          p-label="Login"
          p-help="Letras minúsculas, números, ponto, hífen ou sublinhado"
          p-required
          [p-maxlength]="25"
          [p-disabled]="editando()"
          [(ngModel)]="form.login"
        />
        <po-input
          class="po-md-8"
          name="nome"
          p-label="Nome"
          p-required
          [p-maxlength]="60"
          [(ngModel)]="form.nome"
        />
        <po-email
          class="po-md-6"
          name="email"
          p-label="E-mail"
          [p-optional]="true"
          [(ngModel)]="form.email"
        />
        <po-select
          class="po-md-6"
          name="perfil"
          p-label="Perfil"
          p-required
          [p-options]="opcoesPerfil()"
          [ngModel]="form.perfil"
          (ngModelChange)="form.perfil = $event"
        />

        @if (permissoesDoPerfil().length) {
          <div class="po-md-12 perms">
            @for (p of permissoesDoPerfil(); track p) {
              <po-tag [p-value]="p" p-color="#eef1e9" p-text-color="#37472f" />
            }
          </div>
        }

        <po-switch
          class="po-md-4"
          name="todasFiliais"
          p-label="Acesso a todas as filiais"
          p-label-on="Sim"
          p-label-off="Não"
          [(ngModel)]="form.todasFiliais"
        />
        @if (!form.todasFiliais) {
          <po-multiselect
            class="po-md-8"
            name="filiais"
            p-label="Filiais liberadas"
            p-required
            [p-options]="opcoesFilial()"
            [(ngModel)]="form.filiais"
          />
        }

        <po-switch
          class="po-md-4"
          name="ativo"
          p-label="Usuário ativo"
          p-label-on="Ativo"
          p-label-off="Inativo"
          [p-disabled]="editandoProprio()"
          [(ngModel)]="form.ativo"
        />

        @if (!editando()) {
          <po-input
            class="po-md-5"
            name="senha"
            p-label="Senha provisória"
            p-help="O usuário troca no primeiro acesso"
            p-required
            [(ngModel)]="form.senha"
          />
          <div class="po-md-3 pq-botao-campo">
            <po-button
              p-label="Gerar senha"
              p-icon="an an-arrows-clockwise"
              (p-click)="form.senha = gerarSenha()"
            />
          </div>
        }

        @if (erroForm()) {
          <p class="po-md-12 pq-erro" role="alert">{{ erroForm() }}</p>
        }
      </form>
    </po-modal>

    <!-- Reset de senha -->
    <po-modal
      #modalSenha
      p-title="Resetar senha"
      [p-primary-action]="resetarAcao"
      [p-secondary-action]="cancelarSenhaAcao"
      [p-click-out]="false"
    >
      <p>
        Nova senha provisória para <strong>{{ alvoSenha()?.nome }}</strong> ({{
          alvoSenha()?.login
        }}). As sessões abertas desse usuário serão encerradas, e a troca de senha será exigida no
        próximo acesso.
      </p>
      <div class="po-row">
        <po-input
          class="po-md-8"
          name="novaSenha"
          p-label="Senha provisória"
          p-required
          [(ngModel)]="novaSenha"
        />
        <div class="po-md-4 pq-botao-campo">
          <po-button
            p-label="Gerar senha"
            p-icon="an an-arrows-clockwise"
            (p-click)="novaSenha = gerarSenha()"
          />
        </div>
      </div>
      @if (erroSenha()) {
        <p class="pq-erro" role="alert">{{ erroSenha() }}</p>
      }
    </po-modal>
  `,
  styles: `
    .perms {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 16px;
    }
  `,
})
export class Usuarios implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly notificacao = inject(PoNotificationService);
  private readonly datePipe = inject(DatePipe);

  @ViewChild('modalUsuario', { static: true }) modalUsuario!: PoModalComponent;
  @ViewChild('modalSenha', { static: true }) modalSenha!: PoModalComponent;

  readonly usuarios = signal<Usuario[]>([]);
  readonly perfis = signal<Perfil[]>([]);
  readonly filiais = signal<Filial[]>([]);
  readonly carregando = signal(false);
  readonly salvando = signal(false);

  readonly editando = signal(false);
  readonly erroForm = signal('');
  form: UsuarioForm = this.formVazio();

  readonly alvoSenha = signal<Usuario | null>(null);
  readonly erroSenha = signal('');
  novaSenha = '';

  readonly gerarSenha = gerarSenhaProvisoria;

  // --- Listas ---
  readonly opcoesPerfil = computed<PoSelectOption[]>(() =>
    this.perfis().map((p) => ({ label: p.descricao, value: p.codigo })),
  );

  readonly opcoesFilial = computed<PoMultiselectOption[]>(() =>
    this.filiais().map((f) => ({ label: `${f.codigo} - ${f.nome}`, value: f.codigo })),
  );

  readonly linhas = computed<LinhaUsuario[]>(() =>
    this.usuarios().map((u) => ({
      ...u,
      status: !u.ativo ? 'INATIVO' : u.bloqueado ? 'BLOQUEADO' : u.trocarSenha ? 'TROCA' : 'ATIVO',
      filiaisTexto: u.todasFiliais ? 'Todas' : u.filiais.join(', '),
      ultimoAcessoTexto: u.ultimoAcesso
        ? (this.datePipe.transform(u.ultimoAcesso, 'dd/MM/yyyy HH:mm') ?? '')
        : 'Nunca',
    })),
  );

  readonly colunas: PoTableColumn[] = [
    { property: 'login', label: 'Login', width: '140px' },
    { property: 'nome', label: 'Nome' },
    { property: 'perfilDescricao', label: 'Perfil', width: '230px' },
    { property: 'filiaisTexto', label: 'Filiais' },
    {
      property: 'status',
      label: 'Situação',
      type: 'label',
      width: '170px',
      labels: [
        { value: 'ATIVO', label: 'Ativo', color: '#e6f2c8', textColor: '#37472f' },
        { value: 'TROCA', label: 'Senha provisória', color: '#fdf0cf', textColor: '#664b00' },
        { value: 'BLOQUEADO', label: 'Bloqueado', color: '#f9e0dd', textColor: '#8a231b' },
        { value: 'INATIVO', label: 'Inativo', color: '#e8ebe4', textColor: '#4b5148' },
      ],
    },
    { property: 'ultimoAcessoTexto', label: 'Último acesso', width: '175px' },
  ];

  readonly acoesPagina: PoPageAction[] = [
    { label: 'Novo usuário', icon: 'an an-user-plus', action: () => this.novo() },
    { label: 'Atualizar', icon: 'an an-arrows-clockwise', action: () => this.carregar() },
  ];

  readonly acoesLinha: PoTableAction[] = [
    { label: 'Alterar', icon: 'an an-pencil-simple', action: (u: Usuario) => this.editar(u) },
    { label: 'Resetar senha', icon: 'an an-key', action: (u: Usuario) => this.abrirReset(u) },
    {
      label: 'Desbloquear',
      icon: 'an an-lock-open',
      action: (u: Usuario) => this.desbloquear(u),
      disabled: (u: Usuario) => !u.bloqueado,
    },
    {
      label: 'Ativar / inativar',
      icon: 'an an-power',
      action: (u: Usuario) => this.alternarAtivo(u),
      disabled: (u: Usuario) => u.login === this.auth.usuario()?.login,
    },
  ];

  // --- Ações dos modais ---
  readonly salvarAcao: PoModalAction = { label: 'Salvar', action: () => this.salvar() };
  readonly cancelarAcao: PoModalAction = {
    label: 'Cancelar',
    action: () => this.modalUsuario.close(),
  };
  readonly resetarAcao: PoModalAction = { label: 'Resetar senha', action: () => this.resetar() };
  readonly cancelarSenhaAcao: PoModalAction = {
    label: 'Cancelar',
    action: () => this.modalSenha.close(),
  };

  ngOnInit(): void {
    this.carregando.set(true);
    forkJoin({ perfis: this.api.perfis(), filiais: this.api.filiais() }).subscribe({
      next: ({ perfis, filiais }) => {
        this.perfis.set(perfis);
        this.filiais.set(filiais);
        this.carregar();
      },
      error: () => this.carregando.set(false),
    });
  }

  carregar(): void {
    this.carregando.set(true);
    this.api.usuarios().subscribe({
      next: (lista) => {
        this.usuarios.set(lista);
        this.carregando.set(false);
      },
      error: () => this.carregando.set(false),
    });
  }

  editandoProprio(): boolean {
    return this.editando() && this.form.login === this.auth.usuario()?.login;
  }

  // --- Inclusão / alteração ---
  novo(): void {
    this.editando.set(false);
    this.form = { ...this.formVazio(), senha: gerarSenhaProvisoria() };
    this.abrirForm();
  }

  editar(u: Usuario): void {
    this.editando.set(true);
    this.form = {
      login: u.login,
      nome: u.nome,
      email: u.email,
      perfil: u.perfil,
      todasFiliais: u.todasFiliais,
      filiais: [...u.filiais],
      ativo: u.ativo,
    };
    this.abrirForm();
  }

  private abrirForm(): void {
    this.erroForm.set('');
    this.modalUsuario.open();
  }

  /** O que o perfil escolhido libera (aparece como etiquetas no formulário). */
  permissoesDoPerfil(): string[] {
    const perfil = this.perfis().find((p) => p.codigo === this.form.perfil);
    return (perfil?.permissoes ?? []).map((p) => NOMES_PERMISSAO[p] ?? p);
  }

  private validarForm(): string {
    const f = this.form;
    if (!this.editando() && !LOGIN_VALIDO.test(f.login ?? '')) {
      return 'Login inválido: use de 3 a 25 caracteres (letras minúsculas, números, ponto, hífen ou sublinhado)';
    }
    if (!f.nome?.trim()) return 'Informe o nome';
    if (!f.perfil) return 'Escolha o perfil';
    if (!f.todasFiliais && !f.filiais?.length) return 'Escolha as filiais ou marque acesso a todas';
    if (!this.editando()) return validarSenha(f.senha ?? '', f.login);
    return '';
  }

  salvar(): void {
    if (this.salvando()) return;
    this.form.login = (this.form.login ?? '').trim().toLowerCase();
    const problema = this.validarForm();
    this.erroForm.set(problema);
    if (problema) return;

    const corpo: UsuarioForm = {
      ...this.form,
      nome: this.form.nome.trim(),
      email: (this.form.email ?? '').trim(),
      filiais: this.form.todasFiliais ? [] : this.form.filiais,
    };
    const novo = !this.editando();
    if (!novo) delete corpo.senha;

    this.salvando.set(true);
    this.salvarAcao.loading = true;
    const req = novo ? this.api.incluirUsuario(corpo) : this.api.alterarUsuario(corpo);
    req.subscribe({
      next: () => {
        this.salvando.set(false);
        this.salvarAcao.loading = false;
        this.modalUsuario.close();
        if (novo) {
          this.avisarSenha(`Usuário ${corpo.login} incluído. Senha provisória: ${corpo.senha}`);
        } else {
          this.notificacao.success(`Usuário ${corpo.login} alterado`);
        }
        this.carregar();
      },
      error: () => {
        this.salvando.set(false);
        this.salvarAcao.loading = false;
      },
    });
  }

  // --- Reset de senha ---
  abrirReset(u: Usuario): void {
    this.alvoSenha.set(u);
    this.novaSenha = gerarSenhaProvisoria();
    this.erroSenha.set('');
    this.modalSenha.open();
  }

  resetar(): void {
    const u = this.alvoSenha();
    if (!u) return;
    const problema = validarSenha(this.novaSenha, u.login);
    this.erroSenha.set(problema);
    if (problema) return;

    this.resetarAcao.loading = true;
    this.api.alterarUsuario({ login: u.login, senha: this.novaSenha }).subscribe({
      next: () => {
        this.resetarAcao.loading = false;
        this.modalSenha.close();
        this.avisarSenha(`Senha de ${u.login} resetada. Senha provisória: ${this.novaSenha}`);
        this.carregar();
      },
      error: () => (this.resetarAcao.loading = false),
    });
  }

  // --- Ações rápidas ---
  desbloquear(u: Usuario): void {
    this.api.alterarUsuario({ login: u.login, desbloquear: true }).subscribe(() => {
      this.notificacao.success(`Usuário ${u.login} desbloqueado`);
      this.carregar();
    });
  }

  alternarAtivo(u: Usuario): void {
    this.api.alterarUsuario({ login: u.login, ativo: !u.ativo }).subscribe(() => {
      this.notificacao.success(`Usuário ${u.login} ${u.ativo ? 'inativado' : 'ativado'}`);
      this.carregar();
    });
  }

  /** Aviso com a senha provisória: fica 30 s na tela para dar tempo de copiar. */
  private avisarSenha(mensagem: string): void {
    this.notificacao.success({ message: `${mensagem} (informe ao usuário)`, duration: 30000 });
  }

  private formVazio(): UsuarioForm {
    return {
      login: '',
      nome: '',
      email: '',
      perfil: 'DP',
      todasFiliais: false,
      filiais: [],
      ativo: true,
    };
  }
}
