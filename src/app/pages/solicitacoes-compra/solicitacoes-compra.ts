import { DatePipe } from '@angular/common';
import { Component, OnInit, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  PoButtonModule,
  PoButtonType,
  PoFieldModule,
  PoModalAction,
  PoModalComponent,
  PoModalModule,
  PoPageAction,
  PoPageModule,
  PoSelectOption,
  PoTableAction,
  PoTableColumn,
  PoTableColumnLabel,
  PoTableModule,
} from '@po-ui/ng-components';
import { Subscription } from 'rxjs';

import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { hoje } from '../../core/data';
import { SituacaoSC, Solicitacao, SolicitacaoDetalhe } from '../../core/models';

interface LinhaSolicitacao extends Solicitacao {
  produtoTexto: string;
}

const TAMANHO_PAGINA = 30;
/** O po-select não mostra opção de valor vazio; por isso "todas" tem um código próprio. */
const TODAS = '*';

const VERDE = { color: '#e6f2c8', textColor: '#37472f' };
const AMARELO = { color: '#fdf0cf', textColor: '#664b00' };
const AZUL = { color: '#dfeaf5', textColor: '#1f4668' };
const ROXO = { color: '#ece6f4', textColor: '#4d3570' };
const VERMELHO = { color: '#f9e0dd', textColor: '#8a231b' };
const CINZA = { color: '#e6e8e6', textColor: '#3f4a45' };

/** Na ordem em que a solicitação anda. */
const SITUACOES: (PoTableColumnLabel & { value: SituacaoSC; label: string })[] = [
  { value: 'BLOQUEADA', label: 'Aguardando liberação', ...AMARELO },
  { value: 'REJEITADA', label: 'Rejeitada', ...VERMELHO },
  { value: 'LIBERADA', label: 'Liberada', ...AZUL },
  { value: 'COTACAO', label: 'Em cotação', ...AZUL },
  { value: 'PARCIAL', label: 'Pedido parcial', ...ROXO },
  { value: 'PEDIDO_APROVACAO', label: 'Pedido em aprovação', ...AMARELO },
  { value: 'PEDIDO', label: 'Pedido gerado', ...ROXO },
  { value: 'RECEBIDA', label: 'Recebida', ...VERDE },
  { value: 'ELIMINADA', label: 'Cancelada', ...CINZA },
];
const ANDAMENTO = { value: 'ANDAMENTO', label: 'Varia por item', ...CINZA };

/** Acompanhamento das solicitações de compra (SC1), do envio ao recebimento. */
@Component({
  selector: 'app-solicitacoes-compra',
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
    <po-page-default p-title="Acompanhar solicitações" [p-actions]="acoesPagina">
      <form class="po-row pq-cartao" (ngSubmit)="buscar()">
        <po-input
          class="po-md-3"
          name="busca"
          p-label="Busca"
          p-placeholder="Número, produto ou solicitante"
          p-clean
          [(ngModel)]="busca"
        />
        <po-select
          class="po-md-3"
          name="filial"
          p-label="Filial"
          [p-options]="opcoesFilial()"
          [ngModel]="filial"
          (ngModelChange)="filial = $event"
        />
        <po-select
          class="po-md-2"
          name="situacao"
          p-label="Situação"
          [p-options]="opcoesSituacao"
          [ngModel]="situacao"
          (ngModelChange)="situacao = $event"
        />
        <po-select
          class="po-md-2"
          name="periodo"
          p-label="Emissão"
          [p-options]="opcoesPeriodo"
          [ngModel]="periodo"
          (ngModelChange)="periodo = $event"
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
        @if (soProprias) {
          <p class="nota">Aparecem aqui as solicitações que você criou pelo portal.</p>
        }
        <po-table
          [p-columns]="colunas"
          [p-items]="itens()"
          [p-actions]="acoesLinha"
          [p-loading]="carregando()"
          [p-show-more-disabled]="!temMais()"
          [p-hide-columns-manager]="true"
          [p-literals]="{ noData: semDados() }"
          (p-show-more)="carregarMais()"
        />
      </section>
    </po-page-default>

    <po-modal
      #modal
      p-size="xl"
      [p-title]="'Solicitação ' + (aberta()?.numero ?? '')"
      [p-primary-action]="fecharAcao"
    >
      @if (aberta(); as sc) {
        <dl class="ficha">
          <div>
            <dt>Filial</dt>
            <dd>{{ nomeFilial(sc.filial) }}</dd>
          </div>
          <div>
            <dt>Solicitante</dt>
            <dd>{{ sc.solicitante || '-' }}</dd>
          </div>
          <div>
            <dt>Emissão</dt>
            <dd>{{ sc.emissao | date: 'dd/MM/yyyy' }}</dd>
          </div>
        </dl>
      }
      @if (falhaDetalhe()) {
        <p class="pq-erro" role="alert">Não foi possível carregar os itens</p>
      } @else if (!detalhe()) {
        <p class="nota" role="status">Carregando os itens...</p>
      }
      @for (i of detalhe()?.itens; track i.item) {
        <article class="item">
          <header>
            <h3>{{ i.codigo }} - {{ i.descricao }}</h3>
            <span
              class="situacao"
              [style.background]="rotulo(i.situacao).color"
              [style.color]="rotulo(i.situacao).textColor"
              >{{ rotulo(i.situacao).label }}</span
            >
          </header>
          <dl class="ficha">
            <div>
              <dt>Quantidade</dt>
              <dd>{{ numero(i.quantidade) }} {{ i.unidade }}</dd>
            </div>
            <div>
              <dt>Necessidade</dt>
              <dd>{{ (i.necessidade | date: 'dd/MM/yyyy') || '-' }}</dd>
            </div>
            <div>
              <dt>Armazém</dt>
              <dd>{{ i.armazem }}</dd>
            </div>
            <div>
              <dt>Centro de custo</dt>
              <dd>{{ i.centroCusto.codigo }} - {{ i.centroCusto.descricao }}</dd>
            </div>
            @if (i.comprador) {
              <div>
                <dt>Comprador</dt>
                <dd>{{ i.comprador }}</dd>
              </div>
            }
            @if (i.pedido) {
              <div>
                <dt>Pedido de compra</dt>
                <dd>{{ i.pedido }}</dd>
              </div>
              <div>
                <dt>Previsão de entrega</dt>
                <dd>{{ (i.previsao | date: 'dd/MM/yyyy') || '-' }}</dd>
              </div>
              <div>
                <dt>Recebido</dt>
                <dd>{{ numero(i.recebido) }} {{ i.unidade }}</dd>
              </div>
            }
          </dl>
        </article>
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
    .nota {
      margin: 0 0 12px;
      color: var(--pq-grafite);
    }
    .ficha {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 12px 24px;
      margin: 0 0 16px;
    }
    .ficha dt {
      color: var(--pq-grafite);
      font-size: 0.8125rem;
    }
    .ficha dd {
      margin: 2px 0 0;
      color: var(--pq-musgo-escuro);
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .item {
      padding: 16px 0 0;
      border-top: 1px solid #dfe5da;
    }
    .item header {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 16px;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 12px;
    }
    .item h3 {
      margin: 0;
      color: var(--pq-musgo);
      font-size: 1rem;
    }
    .situacao {
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 0.8125rem;
      font-weight: 600;
    }
  `,
})
export class SolicitacoesCompra implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  @ViewChild('modal', { static: true }) modal!: PoModalComponent;

  readonly tipoSubmit = PoButtonType.Submit;
  readonly soProprias = !this.auth.temPermissao('SC_VER');

  // --- Filtros ---
  busca = '';
  filial = TODAS;
  situacao = TODAS;
  periodo = '90';
  readonly opcoesFilial = signal<PoSelectOption[]>([
    { label: 'Todas as minhas filiais', value: TODAS },
  ]);
  readonly opcoesSituacao: PoSelectOption[] = [
    { label: 'Todas', value: TODAS },
    ...SITUACOES.map(({ label, value }) => ({ label, value })),
  ];
  readonly opcoesPeriodo: PoSelectOption[] = [
    { label: '30 dias', value: '30' },
    { label: '90 dias', value: '90' },
    { label: '1 ano', value: '365' },
    { label: 'Tudo', value: TODAS },
  ];

  // --- Lista ---
  readonly itens = signal<LinhaSolicitacao[]>([]);
  readonly carregando = signal(false);
  readonly temMais = signal(false);
  readonly semDados = signal('Nenhuma solicitação encontrada');
  private pagina = 1;
  private consulta?: Subscription;

  // --- Detalhe ---
  readonly aberta = signal<Solicitacao | null>(null);
  readonly detalhe = signal<SolicitacaoDetalhe | null>(null);
  readonly falhaDetalhe = signal(false);
  private consultaDetalhe?: Subscription;

  readonly colunas: PoTableColumn[] = [
    { property: 'numero', label: 'Número', width: '95px' },
    { property: 'filial', label: 'Filial', width: '70px' },
    { property: 'emissao', label: 'Emissão', type: 'date', width: '115px' },
    {
      property: 'situacao',
      label: 'Situação',
      type: 'label',
      width: '225px',
      labels: [...SITUACOES, ANDAMENTO],
    },
    { property: 'solicitante', label: 'Solicitante' },
    { property: 'produtoTexto', label: 'Produto' },
  ];

  readonly acoesLinha: PoTableAction[] = [
    { label: 'Ver itens', icon: 'an an-eye', action: (s: Solicitacao) => this.abrir(s) },
  ];

  readonly acoesPagina: PoPageAction[] = [
    ...(this.auth.temPermissao('SC_INCLUIR')
      ? [
          {
            label: 'Nova solicitação',
            icon: 'an an-plus',
            action: () => this.router.navigate(['/solicitacao-compra']),
          },
        ]
      : []),
    { label: 'Atualizar', icon: 'an an-arrows-clockwise', action: () => this.buscar() },
  ];

  readonly fecharAcao: PoModalAction = { label: 'Fechar', action: () => this.modal.close() };

  ngOnInit(): void {
    this.api.filiais().subscribe({
      next: (filiais) =>
        this.opcoesFilial.set([
          { label: 'Todas as minhas filiais', value: TODAS },
          ...filiais.map((f) => ({ label: `${f.codigo} - ${f.nome}`, value: f.codigo })),
        ]),
      // a mensagem já aparece pelo interceptor; a busca segue sem o filtro
      error: () => undefined,
    });
    this.buscar();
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
    this.consulta?.unsubscribe(); // uma busca nova descarta a anterior
    this.carregando.set(true);
    this.consulta = this.api
      .solicitacoes({
        busca: this.busca?.trim(),
        filial: this.filial === TODAS ? '' : this.filial,
        situacao: this.situacao === TODAS ? '' : this.situacao,
        desde: this.periodo === TODAS ? '' : hoje(-Number(this.periodo)),
        page: this.pagina,
        pageSize: TAMANHO_PAGINA,
      })
      .subscribe({
        next: (r) => {
          const novas = r.items.map((s) => ({
            ...s,
            produtoTexto: s.itens > 1 ? `${s.produto} (+${s.itens - 1})` : s.produto,
          }));
          this.itens.set(acumular ? [...this.itens(), ...novas] : novas);
          this.temMais.set(r.hasNext);
          this.semDados.set('Nenhuma solicitação encontrada');
          this.carregando.set(false);
        },
        error: () => {
          if (acumular) {
            this.pagina--;
          } else {
            this.itens.set([]);
            this.temMais.set(false);
            this.semDados.set('Não foi possível carregar as solicitações');
          }
          this.carregando.set(false);
        },
      });
  }

  abrir(s: Solicitacao): void {
    this.consultaDetalhe?.unsubscribe();
    this.aberta.set(s);
    this.detalhe.set(null);
    this.falhaDetalhe.set(false);
    this.modal.open();
    this.consultaDetalhe = this.api.solicitacao(s.filial, s.numero).subscribe({
      next: (d) => this.detalhe.set(d),
      error: () => this.falhaDetalhe.set(true),
    });
  }

  rotulo(s: SituacaoSC): { label: string; color?: string; textColor?: string } {
    return SITUACOES.find((x) => x.value === s) ?? { ...ANDAMENTO, label: s };
  }

  numero(n: number): string {
    return n.toLocaleString('pt-BR');
  }

  nomeFilial(codigo: string): string {
    return this.opcoesFilial().find((f) => f.value === codigo)?.label ?? codigo;
  }
}
