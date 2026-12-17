import { Component, ElementRef, OnInit, ViewChild, inject, input, signal } from '@angular/core';
import {
  PoBreadcrumb,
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
import { Subscription, concatMap, from, toArray } from 'rxjs';

import { ApiService } from '../../core/api.service';
import { Funcionario, Holerite, ResumoHolerite } from '../../core/models';
import { mesAno } from './competencia';
import { imprimir } from './imprimir';
import { Recibo } from './recibo';

interface LinhaHolerite extends ResumoHolerite {
  mes: string;
  tipo: string;
  $selected?: boolean;
}

/** Cada holerite é uma consulta ao Protheus. */
const MAX_SELECAO = 12;

/** Holerites de um funcionário: lista, visualização e impressão. */
@Component({
  selector: 'app-holerites',
  imports: [PoPageModule, PoTableModule, PoModalModule, Recibo],
  template: `
    <po-page-default
      [p-title]="funcionario()?.nome ?? 'Holerites'"
      [p-breadcrumb]="trilha"
      [p-actions]="acoesPagina"
    >
      <section class="pq-cartao">
        <p class="nota">
          Matrícula {{ matricula() }}, filial {{ filial() }}. Para imprimir vários de uma vez,
          marque os holerites e clique em "Ver selecionados".
        </p>
        <po-table
          [p-columns]="colunas"
          [p-items]="linhas()"
          [p-actions]="acoesLinha"
          [p-selectable]="true"
          [p-loading]="carregando()"
          [p-hide-columns-manager]="true"
          [p-literals]="{ noData: semDados() }"
        />
      </section>
    </po-page-default>

    <po-modal
      #modal
      p-size="xl"
      [p-title]="quantos() === 1 ? 'Holerite' : quantos() + ' holerites'"
      [p-primary-action]="imprimirAcao"
      [p-secondary-action]="fecharAcao"
    >
      @if (falhou()) {
        <p class="pq-erro" role="alert">Não foi possível carregar o holerite</p>
      } @else if (!recibos().length) {
        <p class="nota" role="status">Carregando...</p>
      }
      <div #folhas class="folhas">
        @for (h of recibos(); track $index) {
          <app-recibo [holerite]="h" />
        }
      </div>
    </po-modal>
  `,
  styles: `
    .nota {
      margin: 0 0 12px;
      color: var(--pq-grafite);
    }
    .folhas {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 24px;
    }
  `,
})
export class Holerites implements OnInit {
  private readonly api = inject(ApiService);
  private readonly notificacao = inject(PoNotificationService);

  /** Parâmetros da rota. */
  readonly filial = input.required<string>();
  readonly matricula = input.required<string>();

  @ViewChild('modal', { static: true }) modal!: PoModalComponent;
  @ViewChild('folhas') folhas?: ElementRef<HTMLElement>;

  readonly funcionario = signal<Funcionario | null>(null);
  readonly linhas = signal<LinhaHolerite[]>([]);
  readonly carregando = signal(false);
  readonly semDados = signal('Nenhum holerite encontrado');

  // --- Modal ---
  readonly quantos = signal(1);
  readonly recibos = signal<Holerite[]>([]);
  readonly falhou = signal(false);
  private consulta?: Subscription;

  readonly trilha: PoBreadcrumb = {
    items: [{ label: 'Funcionários', link: '/funcionarios' }, { label: 'Holerites' }],
  };

  readonly colunas: PoTableColumn[] = [
    { property: 'mes', label: 'Competência', width: '135px' },
    { property: 'tipo', label: 'Tipo' },
    { property: 'pagamento', label: 'Pagamento', type: 'date', width: '120px' },
    { property: 'proventos', label: 'Proventos', type: 'currency', format: 'BRL', width: '122px' },
    { property: 'descontos', label: 'Descontos', type: 'currency', format: 'BRL', width: '122px' },
    { property: 'liquido', label: 'Líquido', type: 'currency', format: 'BRL', width: '122px' },
  ];

  readonly acoesLinha: PoTableAction[] = [
    { label: 'Ver', icon: 'an an-eye', action: (h: LinhaHolerite) => this.abrir([h]) },
  ];

  readonly acoesPagina: PoPageAction[] = [
    { label: 'Ver selecionados', icon: 'an an-printer', action: () => this.abrirSelecionados() },
    { label: 'Atualizar', icon: 'an an-arrows-clockwise', action: () => this.carregar() },
  ];

  readonly imprimirAcao: PoModalAction = {
    label: 'Imprimir',
    disabled: true,
    action: () => this.imprimir(),
  };
  readonly fecharAcao: PoModalAction = { label: 'Fechar', action: () => this.modal.close() };

  ngOnInit(): void {
    this.carregar();
    this.api
      .funcionarios({ filial: this.filial(), busca: this.matricula(), situacao: 'TODOS' })
      .subscribe({
        next: (r) =>
          this.funcionario.set(r.items.find((f) => f.matricula === this.matricula()) ?? null),
        // a mensagem já aparece pelo interceptor; a lista segue sem o nome
        error: () => undefined,
      });
  }

  carregar(): void {
    this.carregando.set(true);
    this.api.holerites(this.filial(), this.matricula()).subscribe({
      next: (lista) => {
        this.linhas.set(
          lista.map((h) => ({
            ...h,
            mes: `${h.competencia.slice(4)}/${h.competencia.slice(0, 4)}`,
            tipo: h.roteiro.descricao || h.roteiro.codigo,
          })),
        );
        this.semDados.set('Nenhum holerite encontrado');
        this.carregando.set(false);
      },
      error: () => {
        this.semDados.set('Não foi possível carregar os holerites');
        this.carregando.set(false);
      },
    });
  }

  abrirSelecionados(): void {
    const marcados = this.linhas().filter((h) => h.$selected);
    if (!marcados.length) {
      this.notificacao.warning('Marque ao menos um holerite');
    } else if (marcados.length > MAX_SELECAO) {
      this.notificacao.warning(`Marque no máximo ${MAX_SELECAO} holerites por vez`);
    } else {
      this.abrir(marcados);
    }
  }

  abrir(lista: LinhaHolerite[]): void {
    this.consulta?.unsubscribe();
    this.quantos.set(lista.length);
    this.recibos.set([]);
    this.falhou.set(false);
    this.imprimirAcao.disabled = true;
    this.modal.open();
    // um de cada vez, para não sobrecarregar o REST do Protheus
    this.consulta = from(lista)
      .pipe(
        concatMap((h) => this.api.holerite(this.filial(), this.matricula(), h)),
        toArray(),
      )
      .subscribe({
        next: (recibos) => {
          this.recibos.set(recibos);
          this.imprimirAcao.disabled = false;
        },
        error: () => this.falhou.set(true),
      });
  }

  private imprimir(): void {
    const [primeiro] = this.recibos();
    if (!primeiro || !this.folhas) return;
    const periodo = this.quantos() === 1 ? ` ${mesAno(primeiro.competencia)}` : 's';
    imprimir(this.folhas.nativeElement, `Holerite${periodo} ${primeiro.nome}`.replace('/', '-'));
  }
}
