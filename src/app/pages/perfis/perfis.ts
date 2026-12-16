import { Component, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  PoBreadcrumb,
  PoFieldModule,
  PoModalAction,
  PoModalComponent,
  PoModalModule,
  PoNotificationService,
  PoPageAction,
  PoPageModule,
  PoTableAction,
  PoTableColumn,
  PoTableModule,
} from '@po-ui/ng-components';

import { ApiService } from '../../core/api.service';
import { NOMES_PERMISSAO, Perfil, PerfilForm, Permissao } from '../../core/models';

interface Modulo {
  titulo: string;
  permissoes: Permissao[];
}

interface LinhaPerfil extends Perfil {
  funcionarios: string;
  compras: string;
}

const MODULOS: Modulo[] = [
  {
    titulo: 'Funcionários',
    permissoes: [
      'FUNC_VER',
      'DOC_VER',
      'DOC_SENS',
      'DOC_ANEXAR',
      'FUNC_INCLUIR',
      'FUNC_ALTERAR',
      'FUNC_HOLERITE',
    ],
  },
  {
    titulo: 'Compras',
    permissoes: ['SC_INCLUIR', 'SC_VER', 'SC_VER_PROPRIAS', 'SC_ALTERAR', 'SC_EXCLUIR'],
  },
];

/** Já podem ser marcadas, mas a função ainda não existe no portal. Tire daqui ao criar a tela. */
const EM_BREVE: Permissao[] = [
  'FUNC_INCLUIR',
  'FUNC_ALTERAR',
  'FUNC_HOLERITE',
  'SC_VER',
  'SC_VER_PROPRIAS',
  'SC_ALTERAR',
  'SC_EXCLUIR',
];

/** O que cada permissão precisa para funcionar (as mesmas regras de server/perfis.ts). */
const REQUER: Partial<Record<Permissao, Permissao[]>> = {
  FUNC_INCLUIR: ['FUNC_VER'],
  FUNC_ALTERAR: ['FUNC_VER'],
  FUNC_HOLERITE: ['FUNC_VER'],
  DOC_VER: ['FUNC_VER'],
  DOC_SENS: ['FUNC_VER', 'DOC_VER'],
  DOC_ANEXAR: ['FUNC_VER', 'DOC_VER'],
};

/** Perfis de acesso (só o ADM). */
@Component({
  selector: 'app-perfis',
  imports: [FormsModule, PoPageModule, PoTableModule, PoModalModule, PoFieldModule],
  template: `
    <po-page-default p-title="Perfis" [p-breadcrumb]="trilha" [p-actions]="acoesPagina">
      <section class="pq-cartao">
        <po-table
          [p-columns]="colunas"
          [p-items]="linhas()"
          [p-actions]="acoesLinha"
          [p-loading]="carregando()"
          [p-hide-columns-manager]="true"
          [p-text-wrap]="true"
        />
      </section>
    </po-page-default>

    <po-modal
      #modal
      [p-title]="codigo() ? 'Alterar perfil' : 'Novo perfil'"
      p-size="lg"
      [p-primary-action]="salvarAcao"
      [p-secondary-action]="cancelarAcao"
      [p-click-out]="false"
    >
      <form>
        <po-input
          name="descricao"
          p-label="Nome do perfil"
          p-required
          [p-maxlength]="60"
          [(ngModel)]="descricao"
        />
        <div class="modulos">
          @for (m of modulos; track m.titulo) {
            <fieldset>
              <legend>{{ m.titulo }}</legend>
              @for (p of m.permissoes; track p) {
                <label class="permissao">
                  <input
                    type="checkbox"
                    [name]="p"
                    [checked]="marcadas().has(p)"
                    (change)="alternar(p)"
                  />
                  <span>{{ nomes[p] }}</span>
                  @if (emBreve(p)) {
                    <small>em breve</small>
                  }
                </label>
              }
            </fieldset>
          }
        </div>
        <p class="nota">
          "Em breve": a função ainda não existe no portal. A permissão fica guardada e passa a valer
          quando a função for publicada.
        </p>
        @if (usuarios()) {
          <p class="nota">
            A mudança vale para {{ usuarios() }}
            {{ usuarios() === 1 ? 'usuário deste perfil' : 'usuários deste perfil' }}.
          </p>
        }
        @if (erro()) {
          <p class="pq-erro" role="alert">{{ erro() }}</p>
        }
      </form>
    </po-modal>
  `,
  styles: `
    .modulos {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 16px;
      margin: 16px 0 8px;
    }
    fieldset {
      min-width: 0;
      margin: 0;
      padding: 12px 16px 16px;
      border: 1px solid var(--pq-linha);
      border-radius: var(--pq-raio);
    }
    legend {
      padding: 0 6px;
      color: var(--pq-musgo);
      font-weight: 600;
    }
    .permissao {
      display: flex;
      gap: 10px;
      align-items: center;
      min-height: 36px;
      color: var(--pq-musgo-escuro);
      cursor: pointer;
    }
    .permissao input {
      flex: none;
      width: 18px;
      height: 18px;
      margin: 0;
      accent-color: var(--pq-musgo);
    }
    .permissao small {
      flex: none;
      margin-left: auto;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--pq-fundo);
      color: var(--pq-grafite);
      font-size: 0.75rem;
    }
    .nota {
      margin: 8px 0;
      color: var(--pq-grafite);
      font-size: 0.875rem;
    }
  `,
})
export class Perfis implements OnInit {
  private readonly api = inject(ApiService);
  private readonly notificacao = inject(PoNotificationService);

  @ViewChild('modal', { static: true }) modal!: PoModalComponent;

  readonly modulos = MODULOS;
  readonly nomes = NOMES_PERMISSAO;

  readonly perfis = signal<Perfil[]>([]);
  readonly carregando = signal(false);

  // --- Formulário ---
  /** Vazio na inclusão. */
  readonly codigo = signal('');
  readonly marcadas = signal<ReadonlySet<Permissao>>(new Set());
  readonly usuarios = signal(0);
  readonly erro = signal('');
  descricao = '';

  readonly linhas = computed<LinhaPerfil[]>(() =>
    this.perfis().map((p) => ({
      ...p,
      funcionarios: resumo(p, MODULOS[0]),
      compras: resumo(p, MODULOS[1]),
    })),
  );

  readonly trilha: PoBreadcrumb = {
    items: [{ label: 'Usuários do portal', link: '/usuarios' }, { label: 'Perfis' }],
  };

  readonly colunas: PoTableColumn[] = [
    { property: 'descricao', label: 'Perfil', width: '20%' },
    { property: 'funcionarios', label: 'Funcionários', width: '35%' },
    { property: 'compras', label: 'Compras', width: '25%' },
    { property: 'usuarios', label: 'Usuários', type: 'number', width: '100px' },
  ];

  readonly acoesPagina: PoPageAction[] = [
    { label: 'Novo perfil', icon: 'an an-plus', action: () => this.abrir() },
  ];

  readonly acoesLinha: PoTableAction[] = [
    {
      label: 'Alterar',
      icon: 'an an-pencil-simple',
      action: (p: Perfil) => this.abrir(p),
      disabled: (p: Perfil) => p.fixo,
    },
  ];

  readonly salvarAcao: PoModalAction = { label: 'Salvar', action: () => this.salvar() };
  readonly cancelarAcao: PoModalAction = { label: 'Cancelar', action: () => this.modal.close() };

  ngOnInit(): void {
    this.carregar();
  }

  carregar(): void {
    this.carregando.set(true);
    this.api.perfis().subscribe({
      next: (lista) => {
        this.perfis.set(lista);
        this.carregando.set(false);
      },
      error: () => this.carregando.set(false),
    });
  }

  emBreve(p: Permissao): boolean {
    return EM_BREVE.includes(p);
  }

  abrir(p?: Perfil): void {
    this.codigo.set(p?.codigo ?? '');
    this.descricao = p?.descricao ?? '';
    this.marcadas.set(new Set(p?.permissoes));
    this.usuarios.set(p?.usuarios ?? 0);
    this.erro.set('');
    this.modal.open();
  }

  /** Marca junto o que a permissão exige; ao desmarcar, tira o que dependia dela. */
  alternar(p: Permissao): void {
    const nova = new Set(this.marcadas());
    if (nova.has(p)) {
      nova.delete(p);
      for (const [dependente, requer] of Object.entries(REQUER)) {
        if (requer.includes(p)) nova.delete(dependente as Permissao);
      }
    } else {
      nova.add(p);
      REQUER[p]?.forEach((r) => nova.add(r));
      // ver todas ou só as próprias: uma exclui a outra
      if (p === 'SC_VER') nova.delete('SC_VER_PROPRIAS');
      if (p === 'SC_VER_PROPRIAS') nova.delete('SC_VER');
    }
    this.marcadas.set(nova);
    this.erro.set('');
  }

  private validar(): string {
    const m = this.marcadas();
    if (!this.descricao?.trim()) return 'Informe o nome do perfil';
    if (!m.size) return 'Marque ao menos uma permissão';
    if (
      (m.has('SC_ALTERAR') || m.has('SC_EXCLUIR')) &&
      !m.has('SC_VER') &&
      !m.has('SC_VER_PROPRIAS')
    ) {
      return 'Para alterar ou excluir SC, marque também "Ver SC" ou "Ver somente as SC que o usuário criou"';
    }
    return '';
  }

  salvar(): void {
    if (this.salvarAcao.loading) return;
    const problema = this.validar();
    this.erro.set(problema);
    if (problema) return;

    const corpo: PerfilForm = {
      descricao: this.descricao.trim(),
      permissoes: [...this.marcadas()],
    };
    const codigo = this.codigo();
    const req = codigo
      ? this.api.alterarPerfil({ ...corpo, codigo })
      : this.api.incluirPerfil(corpo);

    this.salvarAcao.loading = true;
    req.subscribe({
      next: () => {
        this.salvarAcao.loading = false;
        this.modal.close();
        this.notificacao.success(`Perfil ${corpo.descricao} ${codigo ? 'alterado' : 'incluído'}`);
        this.carregar();
      },
      error: () => (this.salvarAcao.loading = false),
    });
  }
}

function resumo(p: Perfil, m: Modulo): string {
  const nomes = m.permissoes.filter((x) => p.permissoes.includes(x)).map((x) => NOMES_PERMISSAO[x]);
  if (nomes.length === m.permissoes.length || p.fixo) return 'Tudo';
  return nomes.join(', ') || 'Sem acesso';
}
