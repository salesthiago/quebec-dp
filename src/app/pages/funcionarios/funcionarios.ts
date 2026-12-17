import { DatePipe } from '@angular/common';
import { Component, OnInit, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  PoButtonModule,
  PoFieldModule,
  PoModalAction,
  PoModalComponent,
  PoModalModule,
  PoPageModule,
  PoSelectOption,
  PoTableAction,
  PoTableColumn,
  PoTableModule,
  PoButtonType,
} from '@po-ui/ng-components';

import { Subscription } from 'rxjs';

import { ApiService, FiltroFuncionarios } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { salario } from '../../core/dinheiro';
import { CadastroFuncionario, Funcionario } from '../../core/models';

interface LinhaFuncionario extends Funcionario {
  funcaoDescricao: string;
  centroCustoDescricao: string;
  situacaoDescricao: string;
}

const TAMANHO_PAGINA = 30;
/** O po-select não mostra opção de valor vazio; por isso "todas" tem um código próprio. */
const TODAS_FILIAIS = '*';

@Component({
  selector: 'app-funcionarios',
  imports: [
    DatePipe,
    FormsModule,
    PoPageModule,
    PoFieldModule,
    PoButtonModule,
    PoTableModule,
    PoModalModule,
  ],
  template: `
    <po-page-default p-title="Funcionários">
      <form class="po-row pq-cartao" (ngSubmit)="buscar()">
        <po-input
          class="po-md-5"
          name="busca"
          p-label="Nome ou matrícula"
          p-clean
          [(ngModel)]="filtro.busca"
        />
        <po-select
          class="po-md-3"
          name="filial"
          p-label="Filial"
          [p-options]="opcoesFilial()"
          [ngModel]="filtro.filial"
          (ngModelChange)="filtro.filial = $event"
        />
        <po-select
          class="po-md-2"
          name="situacao"
          p-label="Situação"
          [p-options]="opcoesSituacao"
          [ngModel]="filtro.situacao"
          (ngModelChange)="filtro.situacao = $event"
        />
        <div class="po-md-2 pq-botao-campo">
          <po-button
            p-label="Buscar"
            p-kind="primary"
            [p-type]="tipoSubmit"
            p-icon="an an-magnifying-glass"
          />
        </div>
      </form>

      <section class="pq-cartao">
        @if (total() !== null) {
          <p class="total">
            <strong>{{ total() }}</strong>
            {{ total() === 1 ? 'funcionário encontrado' : 'funcionários encontrados' }}
          </p>
        }

        <po-table
          [p-columns]="colunas"
          [p-items]="itens()"
          [p-actions]="acoesLinha"
          [p-loading]="carregando()"
          [p-show-more-disabled]="!temMais()"
          [p-hide-columns-manager]="false"
          (p-show-more)="carregarMais()"
        />
      </section>
    </po-page-default>

    <po-modal #modal p-title="Cadastro do funcionário" p-size="lg" [p-primary-action]="fecharAcao">
      @if (aberto(); as f) {
        <p class="quem">
          <strong>{{ f.nome }}</strong>
          Matrícula {{ f.matricula }}, {{ f.nomeFilial || f.filial }}
        </p>
        @if (cadastro(); as c) {
          <h3>Dados profissionais</h3>
          <dl class="pq-ficha">
            <div>
              <dt>Função</dt>
              <dd>{{ f.funcao?.descricao || vazio }}</dd>
            </div>
            <div>
              <dt>Admissão</dt>
              <dd>{{ (f.admissao | date: 'dd/MM/yyyy') || vazio }}</dd>
            </div>
            <div>
              <dt>Salário</dt>
              <dd>{{ salario(c.salario, c.categoria) }}</dd>
            </div>
            <div class="inteiro">
              <dt>Centro de custo</dt>
              <dd>{{ f.centroCusto?.descricao || vazio }}</dd>
            </div>
            <div class="inteiro">
              <dt>Turno</dt>
              <dd>{{ c.turno?.descricao || c.turno?.codigo || vazio }}</dd>
            </div>
          </dl>

          <h3>Documento e endereço</h3>
          <dl class="pq-ficha">
            <div>
              <dt>CPF</dt>
              <dd>{{ c.cpf || vazio }}</dd>
            </div>
            <div class="dois">
              <dt>Endereço</dt>
              <dd>{{ logradouro(c) || vazio }}</dd>
            </div>
            <div>
              <dt>Bairro</dt>
              <dd>{{ c.endereco.bairro || vazio }}</dd>
            </div>
            <div>
              <dt>Cidade</dt>
              <dd>{{ cidade(c) || vazio }}</dd>
            </div>
            <div>
              <dt>CEP</dt>
              <dd>{{ cep(c) || vazio }}</dd>
            </div>
          </dl>
        } @else if (falhaCadastro()) {
          <p class="pq-erro" role="alert">Não foi possível carregar o cadastro</p>
        } @else {
          <p role="status">Carregando...</p>
        }
      }
    </po-modal>
  `,
  styles: `
    .po-row {
      margin-left: 0;
      margin-right: 0;
      padding-left: 12px;
      padding-right: 12px;
    }
    /* divide a linha com o botão de colunas da tabela */
    .total {
      margin: 8px 0 -32px;
      color: var(--pq-grafite);
    }
    .quem {
      margin: 0;
      line-height: 1.5;
      color: var(--pq-grafite);
    }
    .quem strong {
      color: var(--pq-musgo);
      display: block;
      font-size: 1.25rem;
    }
    h3 {
      margin: 28px 0 16px;
      padding-bottom: 8px;
      border-bottom: 1px solid var(--pq-linha);
      color: var(--pq-musgo);
      font-size: 1rem;
      font-weight: 600;
    }
    .pq-ficha {
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 20px 32px;
    }
    .dois {
      grid-column: span 2;
    }
    .inteiro {
      grid-column: 1 / -1;
    }
    @media (max-width: 600px) {
      .pq-ficha {
        grid-template-columns: minmax(0, 1fr);
      }
      .dois {
        grid-column: auto;
      }
    }
    .total strong {
      color: var(--pq-musgo);
    }
  `,
})
export class Funcionarios implements OnInit {
  readonly tipoSubmit = PoButtonType.Submit;
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  @ViewChild('modal', { static: true }) modal!: PoModalComponent;

  // --- Cadastro aberto ---
  readonly vazio = 'Não informado';
  readonly salario = salario;
  readonly aberto = signal<Funcionario | null>(null);
  readonly cadastro = signal<CadastroFuncionario | null>(null);
  readonly falhaCadastro = signal(false);
  readonly fecharAcao: PoModalAction = { label: 'Fechar', action: () => this.modal.close() };
  private consulta?: Subscription;

  filtro: FiltroFuncionarios = { busca: '', filial: TODAS_FILIAIS, situacao: 'ATIVO' };
  private pagina = 1;

  readonly itens = signal<LinhaFuncionario[]>([]);
  readonly carregando = signal(false);
  readonly temMais = signal(false);
  readonly total = signal<number | null>(null);
  readonly opcoesFilial = signal<PoSelectOption[]>([
    { label: 'Todas as minhas filiais', value: TODAS_FILIAIS },
  ]);

  readonly opcoesSituacao: PoSelectOption[] = [
    { label: 'Ativos', value: 'ATIVO' },
    { label: 'Afastados', value: 'AFASTADO' },
    { label: 'Em férias', value: 'FERIAS' },
    { label: 'Demitidos', value: 'DEMITIDO' },
    { label: 'Todos', value: 'TODOS' },
  ];

  readonly colunas: PoTableColumn[] = [
    { property: 'filial', label: 'Filial', width: '85px' },
    { property: 'matricula', label: 'Matrícula', width: '100px' },
    { property: 'nome', label: 'Nome' },
    {
      property: 'situacaoDescricao',
      label: 'Situação',
      type: 'label',
      width: '110px',
      labels: [
        { value: 'Ativo', label: 'Ativo', color: '#e6f2c8', textColor: '#37472f' },
        { value: 'Afastado', label: 'Afastado', color: '#fdf0cf', textColor: '#664b00' },
        { value: 'Ferias', label: 'Férias', color: '#dfeaf5', textColor: '#1f4668' },
        { value: 'Transferido', label: 'Transferido', color: '#ece6f4', textColor: '#4d3570' },
        { value: 'Demitido', label: 'Demitido', color: '#f9e0dd', textColor: '#8a231b' },
      ],
    },
    // quem só cuida dos anexos não recebe estes dados do servidor
    ...(this.auth.temPermissao('FUNC_VER')
      ? [
          { property: 'cpf', label: 'CPF', width: '140px' },
          { property: 'funcaoDescricao', label: 'Função' },
          { property: 'centroCustoDescricao', label: 'Centro de custo' },
          { property: 'admissao', label: 'Admissão', type: 'date', width: '120px' },
        ]
      : []),
  ];

  readonly acoesLinha: PoTableAction[] = [
    ...(this.auth.temPermissao('FUNC_DADOS')
      ? [
          {
            label: 'Ver cadastro',
            icon: 'an an-identification-card',
            action: (f: Funcionario) => this.abrirCadastro(f),
          },
        ]
      : []),
    ...(this.auth.temPermissao('FUNC_HOLERITE')
      ? [
          {
            label: 'Holerites',
            icon: 'an an-receipt',
            action: (f: Funcionario) =>
              this.router.navigate(['/funcionarios', f.filial, f.matricula, 'holerites']),
          },
        ]
      : []),
    ...(this.auth.temPermissao('DOC_VER')
      ? [
          {
            label: 'Anexos',
            icon: 'an an-paperclip',
            action: (f: Funcionario) =>
              this.router.navigate(['/funcionarios', f.filial, f.matricula]),
          },
        ]
      : []),
  ];

  ngOnInit(): void {
    this.api.filiais().subscribe({
      next: (filiais) =>
        this.opcoesFilial.set([
          { label: 'Todas as minhas filiais', value: TODAS_FILIAIS },
          ...filiais.map((f) => ({ label: `${f.codigo} - ${f.nome}`, value: f.codigo })),
        ]),
      // a mensagem já aparece pelo interceptor; a busca segue sem o filtro
      error: () => undefined,
    });
    this.buscar();
  }

  abrirCadastro(f: Funcionario): void {
    this.consulta?.unsubscribe();
    this.aberto.set(f);
    this.cadastro.set(null);
    this.falhaCadastro.set(false);
    this.modal.open();
    this.consulta = this.api.cadastro(f.filial, f.matricula).subscribe({
      next: (c) => this.cadastro.set(c),
      error: () => this.falhaCadastro.set(true),
    });
  }

  logradouro({ endereco: e }: CadastroFuncionario): string {
    // o número pode já vir escrito junto com o logradouro
    const numero = e.logradouro.split(/[\s,]+/).includes(e.numero) ? '' : e.numero;
    return [e.logradouro, numero, e.complemento].filter(Boolean).join(', ');
  }

  cidade({ endereco: e }: CadastroFuncionario): string {
    return [e.municipio, e.uf].filter(Boolean).join('/');
  }

  cep({ endereco: e }: CadastroFuncionario): string {
    return e.cep.replace(/^(\d{5})(\d{3})$/, '$1-$2');
  }

  buscar(): void {
    this.pagina = 1;
    this.carregar(false);
  }

  carregarMais(): void {
    if (!this.temMais() || this.carregando()) return;
    this.pagina++;
    this.carregar(true);
  }

  private carregar(acumular: boolean): void {
    this.carregando.set(true);
    this.api
      .funcionarios({
        ...this.filtro,
        busca: this.filtro.busca?.trim(),
        filial: this.filtro.filial === TODAS_FILIAIS ? '' : this.filtro.filial,
        page: this.pagina,
        pageSize: TAMANHO_PAGINA,
      })
      .subscribe({
        next: (r) => {
          const novos = r.items.map((f) => ({
            ...f,
            funcaoDescricao: f.funcao?.descricao ?? '',
            centroCustoDescricao: f.centroCusto?.descricao ?? '',
            situacaoDescricao: f.situacao?.descricao ?? '',
          }));
          this.itens.set(acumular ? [...this.itens(), ...novos] : novos);
          this.temMais.set(r.hasNext);
          this.total.set(r.total ?? null);
          this.carregando.set(false);
        },
        error: () => {
          if (acumular) this.pagina--;
          this.carregando.set(false);
        },
      });
  }
}
