import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  PoButtonModule,
  PoComboFilter,
  PoComboFilterMode,
  PoComboOption,
  PoFieldModule,
  PoPageModule,
  PoSelectOption,
  PoTableAction,
  PoTableColumn,
  PoTableModule,
} from '@po-ui/ng-components';
import { Observable, Subject, forkJoin, map, of, takeUntil } from 'rxjs';

import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { hoje } from '../../core/data';
import { CodigoDescricao, ItemSolicitacao, Produto, SolicitacaoIncluida } from '../../core/models';
import { mensagemErro } from '../../core/senha';

interface LinhaItem extends ItemSolicitacao {
  id: number;
  produtoTexto: string;
  quantidadeTexto: string;
  armazemTexto: string;
  centroCustoTexto: string;
}

const MAX_ITENS = 99;
/** Armazém usado quando o produto não tem armazém padrão (B1_LOCPAD). */
const ARMAZEM_GERAL = '01';

/** Inclusão de solicitação de compra (SC1, pela MATA110). */
@Component({
  selector: 'app-solicitacao-compra',
  imports: [FormsModule, PoPageModule, PoFieldModule, PoButtonModule, PoTableModule],
  template: `
    <po-page-default p-title="Solicitação de compra">
      @if (incluida(); as sc) {
        <section class="pq-cartao pronto" role="status">
          <i class="an an-check-circle" aria-hidden="true"></i>
          <h2>Solicitação {{ sc.numero }} incluída</h2>
          <p>
            Filial {{ sc.filial }}, {{ sc.itens }} {{ sc.itens === 1 ? 'item' : 'itens' }},
            solicitante {{ sc.solicitante }}.
          </p>
          <div class="depois">
            <po-button p-label="Nova solicitação" p-kind="primary" (p-click)="recomecar()" />
            @if (podeVer) {
              <po-button p-label="Acompanhar" (p-click)="acompanhar()" />
            }
          </div>
        </section>
      } @else {
        <section class="pq-cartao po-row topo">
          <po-select
            class="po-md-6"
            name="filial"
            p-label="Filial"
            p-required
            [p-help]="itens().length ? 'Para trocar a filial, remova os itens' : ''"
            [p-disabled]="itens().length > 0"
            [p-options]="opcoesFilial()"
            [ngModel]="filial()"
            (ngModelChange)="trocarFilial($event)"
          />
          <po-input
            class="po-md-6"
            name="solicitante"
            p-label="Solicitante"
            p-disabled="true"
            [ngModel]="solicitante()"
          />
        </section>

        <form class="pq-cartao po-row" (ngSubmit)="adicionar()">
          <po-combo
            class="po-md-8"
            name="produto"
            p-label="Produto"
            p-placeholder="Digite o código ou parte da descrição"
            p-required
            p-clean
            [p-filter-service]="filtroProduto()"
            [p-debounce-time]="400"
            [p-disabled]="!pronta()"
            [ngModel]="produto()"
            (ngModelChange)="escolherProduto($event)"
          />
          <po-decimal
            class="po-md-4"
            name="quantidade"
            [p-label]="unidade() ? 'Quantidade (' + unidade() + ')' : 'Quantidade'"
            p-required
            [p-decimals-length]="2"
            [p-thousand-maxlength]="9"
            [p-disabled]="!pronta()"
            [(ngModel)]="quantidade"
          />
          <po-select
            class="po-md-4"
            name="armazem"
            p-label="Armazém"
            p-required
            [p-options]="opcoesArmazem()"
            [p-disabled]="!pronta()"
            [ngModel]="armazem()"
            (ngModelChange)="armazem.set($event)"
          />
          <po-datepicker
            class="po-md-3"
            name="necessidade"
            p-label="Necessidade"
            p-required
            p-format="dd/mm/yyyy"
            [p-min-date]="dataMinima"
            [p-disabled]="!pronta()"
            [(ngModel)]="necessidade"
          />
          <po-combo
            class="po-md-5"
            name="centroCusto"
            p-label="Centro de custo"
            p-required
            p-clean
            [p-options]="opcoesCentroCusto()"
            [p-filter-mode]="contem"
            [p-disabled]="!pronta()"
            [ngModel]="centroCusto()"
            (ngModelChange)="centroCusto.set($event)"
          />
          @if (erro()) {
            <p class="po-md-12 pq-erro" role="alert">{{ erro() }}</p>
          }
          <div class="po-md-12 acoes">
            <po-button
              p-label="Adicionar item"
              p-icon="an an-plus"
              [p-disabled]="!pronta() || enviando()"
              (p-click)="adicionar()"
            />
          </div>
        </form>

        <section class="pq-cartao">
          <po-table
            [p-columns]="colunas"
            [p-items]="itens()"
            [p-actions]="acoesLinha"
            [p-hide-columns-manager]="true"
            [p-literals]="{ noData: 'Nenhum item adicionado' }"
          />
          @if (aviso()) {
            <p class="pq-erro" role="alert">{{ aviso() }}</p>
          }
          <div class="acoes enviar">
            <po-button
              p-label="Enviar solicitação"
              p-kind="primary"
              [p-loading]="enviando()"
              [p-disabled]="!itens().length"
              (p-click)="enviar()"
            />
          </div>
        </section>
      }
    </po-page-default>
  `,
  styles: `
    .po-row {
      margin-left: 0;
      margin-right: 0;
      padding-left: 12px;
      padding-right: 12px;
    }
    .acoes {
      display: flex;
      justify-content: flex-end;
    }
    .enviar {
      margin-top: 16px;
    }
    .pronto {
      display: grid;
      justify-items: center;
      gap: 12px;
      padding: 48px 20px;
      text-align: center;
    }
    .depois {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      justify-content: center;
    }
    .pronto i {
      color: var(--pq-folha);
      font-size: 48px;
    }
    .pronto h2 {
      margin: 0;
      color: var(--pq-musgo);
      font-size: 1.375rem;
    }
    .pronto p {
      margin: 0 0 12px;
      color: var(--pq-grafite);
    }
  `,
})
export class SolicitacaoCompra implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly podeVer = this.auth.temPermissao('SC_VER') || this.auth.temPermissao('SC_VER_PROPRIAS');

  readonly contem = PoComboFilterMode.contains;
  readonly dataMinima = hoje();
  readonly solicitante = computed(() => this.auth.usuario()?.nome ?? '');

  // --- Cadastros ---
  readonly opcoesFilial = signal<PoSelectOption[]>([]);
  readonly opcoesArmazem = signal<PoSelectOption[]>([]);
  readonly opcoesCentroCusto = signal<PoComboOption[]>([]);
  /** Armazéns e centros de custo da filial escolhida já carregados. */
  readonly pronta = signal(false);
  /** Produtos vistos nas buscas: o combo só devolve o código. */
  private readonly produtos = new Map<string, Produto>();

  // --- Solicitação ---
  readonly filial = signal('');
  readonly itens = signal<LinhaItem[]>([]);
  readonly enviando = signal(false);
  readonly aviso = signal('');
  readonly incluida = signal<SolicitacaoIncluida | null>(null);
  private proximoId = 1;

  // --- Item em digitação ---
  readonly produto = signal('');
  readonly armazem = signal('');
  readonly centroCusto = signal('');
  readonly erro = signal('');
  quantidade: number | null = null;
  necessidade = '';

  readonly unidade = computed(() => this.produtos.get(this.produto())?.unidade ?? '');

  /** Um filtro por filial: ao trocar, o combo descarta a lista da anterior. */
  readonly filtroProduto = computed(() => this.criarFiltro(this.filial()));

  readonly colunas: PoTableColumn[] = [
    { property: 'produtoTexto', label: 'Produto' },
    { property: 'quantidadeTexto', label: 'Quantidade', width: '130px' },
    { property: 'armazemTexto', label: 'Armazém', width: '170px' },
    { property: 'necessidade', label: 'Necessidade', type: 'date', width: '125px' },
    { property: 'centroCustoTexto', label: 'Centro de custo' },
  ];

  readonly acoesLinha: PoTableAction[] = [
    {
      label: 'Remover',
      icon: 'an an-trash',
      action: (i: LinhaItem) => this.itens.update((l) => l.filter((x) => x.id !== i.id)),
      disabled: () => this.enviando(),
    },
  ];

  ngOnInit(): void {
    this.api.filiais().subscribe({
      next: (filiais) => {
        this.opcoesFilial.set(
          filiais.map((f) => ({ label: `${f.codigo} - ${f.nome}`, value: f.codigo })),
        );
        if (filiais.length === 1) this.trocarFilial(filiais[0].codigo);
      },
      // a mensagem já aparece pelo interceptor
      error: () => undefined,
    });
  }

  trocarFilial(filial: string): void {
    if (!filial || filial === this.filial()) return;
    this.filial.set(filial);
    this.pronta.set(false);
    this.produtos.clear();
    this.produto.set('');
    this.armazem.set('');
    this.centroCusto.set('');
    this.opcoesArmazem.set([]);
    this.opcoesCentroCusto.set([]);

    forkJoin({
      armazens: this.api.armazens(filial),
      centros: this.api.centrosCusto(filial),
    }).subscribe({
      next: ({ armazens, centros }) => {
        if (filial !== this.filial()) return; // trocou de novo antes da resposta
        this.opcoesArmazem.set(armazens.map(opcao));
        this.opcoesCentroCusto.set(centros.map(opcao));
        this.pronta.set(true);
      },
      error: () => {
        // sem os cadastros não dá para seguir: libera escolher a filial outra vez
        if (filial === this.filial()) this.filial.set('');
      },
    });
  }

  /** Sem texto, traz os primeiros produtos; com texto, busca por código ou descrição. */
  private criarFiltro(filial: string): PoComboFilter {
    const novaBusca = new Subject<void>();
    return {
      getFilteredData: ({ value }: { value: string }): Observable<PoComboOption[]> => {
        // o combo não cancela a busca anterior: a resposta atrasada trocaria a lista
        novaBusca.next();
        if (!filial) return of([]);
        return this.api.produtos(filial, (value ?? '').trim()).pipe(
          takeUntil(novaBusca),
          map((lista) => {
            lista.forEach((p) => this.produtos.set(p.codigo, p));
            return lista.map((p) => ({ value: p.codigo, label: rotulo(p) }));
          }),
        );
      },
      getObjectByValue: (codigo: string | number): Observable<PoComboOption> => {
        const p = this.produtos.get(String(codigo));
        return of({ value: String(codigo), label: p ? rotulo(p) : String(codigo) });
      },
    };
  }

  /** Como no Protheus, o produto traz o seu armazém padrão; sem ele, o 01. */
  escolherProduto(codigo: string | undefined): void {
    this.produto.set(codigo ?? '');
    if (!codigo) return;
    const padrao = this.produtos.get(codigo)?.armazemPadrao || ARMAZEM_GERAL;
    // armazém fora do cadastro da filial: fica em branco para a pessoa escolher
    this.armazem.set(this.opcoesArmazem().some((o) => o.value === padrao) ? padrao : '');
  }

  adicionar(): void {
    if (!this.pronta()) return;
    const problema = this.validar();
    this.erro.set(problema);
    if (problema) return;

    const p = this.produtos.get(this.produto());
    const quantidade = Number(this.quantidade);
    this.itens.update((lista) => [
      ...lista,
      {
        id: this.proximoId++,
        produto: this.produto(),
        quantidade,
        armazem: this.armazem(),
        necessidade: this.necessidade,
        centroCusto: this.centroCusto(),
        produtoTexto: p ? rotulo(p) : this.produto(),
        quantidadeTexto: `${quantidade.toLocaleString('pt-BR')} ${p?.unidade ?? ''}`.trim(),
        armazemTexto: rotuloDe(this.opcoesArmazem(), this.armazem()),
        centroCustoTexto: rotuloDe(this.opcoesCentroCusto(), this.centroCusto()),
      },
    ]);
    // necessidade e centro de custo costumam se repetir no próximo item
    this.produto.set('');
    this.quantidade = null;
    this.aviso.set('');
  }

  private validar(): string {
    if (this.itens().length >= MAX_ITENS) return `Limite de ${MAX_ITENS} itens por solicitação`;
    if (!this.produto()) return 'Escolha o produto';
    if (!(Number(this.quantidade) > 0)) return 'Informe uma quantidade maior que zero';
    if (!this.armazem()) return 'Escolha o armazém';
    if (!this.necessidade) return 'Informe a data de necessidade';
    if (this.necessidade < hoje()) return 'A necessidade não pode ser anterior a hoje';
    if (!this.centroCusto()) return 'Escolha o centro de custo';
    return '';
  }

  enviar(): void {
    if (this.enviando() || !this.itens().length) return;
    if (this.produto() || this.quantidade) {
      this.aviso.set('Há um item preenchido que não foi adicionado. Adicione ou limpe os campos');
      return;
    }
    this.aviso.set('');
    this.enviando.set(true);
    const itens = this.itens().map(
      ({ produto, quantidade, armazem, necessidade, centroCusto }): ItemSolicitacao => ({
        produto,
        quantidade,
        armazem,
        necessidade,
        centroCusto,
      }),
    );
    this.api.incluirSolicitacao(this.filial(), itens).subscribe({
      next: (sc) => {
        this.enviando.set(false);
        this.incluida.set(sc);
      },
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        const motivo = mensagemErro(e);
        // sem resposta do Protheus, a solicitação pode ter sido gravada
        this.aviso.set(
          e.status === 0 || e.status === 504 || /indispon/i.test(motivo)
            ? 'Não foi possível confirmar o envio. Confira com Compras se a solicitação entrou antes de enviar de novo'
            : motivo,
        );
      },
    });
  }

  acompanhar(): void {
    this.router.navigate(['/solicitacoes-compra']);
  }

  recomecar(): void {
    this.itens.set([]);
    this.erro.set('');
    this.aviso.set('');
    this.necessidade = '';
    this.incluida.set(null);
  }
}

function rotulo(c: CodigoDescricao): string {
  return `${c.codigo} - ${c.descricao}`;
}

function opcao(c: CodigoDescricao): { label: string; value: string } {
  return { label: rotulo(c), value: c.codigo };
}

function rotuloDe(opcoes: { label?: string; value: string | number }[], valor: string): string {
  return opcoes.find((o) => o.value === valor)?.label ?? valor;
}
