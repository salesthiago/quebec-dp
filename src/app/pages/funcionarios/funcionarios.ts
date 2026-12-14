import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  PoButtonModule,
  PoFieldModule,
  PoPageModule,
  PoSelectOption,
  PoTableColumn,
  PoTableModule,
  PoButtonType,
} from '@po-ui/ng-components';

import { ApiService, FiltroFuncionarios } from '../../core/api.service';
import { Funcionario } from '../../core/models';

interface LinhaFuncionario extends Funcionario {
  funcaoDescricao: string;
  centroCustoDescricao: string;
  situacaoDescricao: string;
}

const TAMANHO_PAGINA = 30;

@Component({
  selector: 'app-funcionarios',
  imports: [FormsModule, PoPageModule, PoFieldModule, PoButtonModule, PoTableModule],
  template: `
    <po-page-default p-title="Funcionários">
      <form class="po-row filtros" (ngSubmit)="buscar()">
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
        <div class="po-md-2 filtros__botao">
          <po-button
            p-label="Buscar"
            p-kind="primary"
            [p-type]="tipoSubmit"
            p-icon="an an-magnifying-glass"
          />
        </div>
      </form>

      @if (total() !== null) {
        <p class="total">{{ total() }} funcionário(s) encontrado(s)</p>
      }

      <po-table
        [p-columns]="colunas"
        [p-items]="itens()"
        [p-loading]="carregando()"
        [p-show-more-disabled]="!temMais()"
        [p-hide-columns-manager]="false"
        p-striped
        (p-show-more)="carregarMais()"
      />
    </po-page-default>
  `,
  styles: `
    .filtros__botao {
      padding-top: 28px;
    }
    .total {
      margin: 0 0 8px;
      color: var(--color-neutral-dark-70, #555);
    }
  `,
})
export class Funcionarios implements OnInit {
  readonly tipoSubmit = PoButtonType.Submit;
  private readonly api = inject(ApiService);

  filtro: FiltroFuncionarios = { busca: '', filial: '', situacao: 'ATIVO' };
  private pagina = 1;

  readonly itens = signal<LinhaFuncionario[]>([]);
  readonly carregando = signal(false);
  readonly temMais = signal(false);
  readonly total = signal<number | null>(null);
  readonly opcoesFilial = signal<PoSelectOption[]>([
    { label: 'Todas as minhas filiais', value: '' },
  ]);

  readonly opcoesSituacao: PoSelectOption[] = [
    { label: 'Ativos', value: 'ATIVO' },
    { label: 'Afastados', value: 'AFASTADO' },
    { label: 'Em férias', value: 'FERIAS' },
    { label: 'Demitidos', value: 'DEMITIDO' },
    { label: 'Todos', value: 'TODOS' },
  ];

  readonly colunas: PoTableColumn[] = [
    { property: 'filial', label: 'Filial', width: '80px' },
    { property: 'matricula', label: 'Matrícula', width: '100px' },
    { property: 'nome', label: 'Nome' },
    { property: 'cpf', label: 'CPF', width: '140px' },
    { property: 'funcaoDescricao', label: 'Função' },
    { property: 'centroCustoDescricao', label: 'Centro de custo' },
    { property: 'admissao', label: 'Admissão', type: 'date', width: '110px' },
    {
      property: 'situacaoDescricao',
      label: 'Situação',
      type: 'label',
      width: '120px',
      labels: [
        { value: 'Ativo', label: 'Ativo', color: 'color-11' },
        { value: 'Afastado', label: 'Afastado', color: 'color-08' },
        { value: 'Ferias', label: 'Férias', color: 'color-02' },
        { value: 'Transferido', label: 'Transferido', color: 'color-05' },
        { value: 'Demitido', label: 'Demitido', color: 'color-07' },
      ],
    },
  ];

  ngOnInit(): void {
    this.api.filiais().subscribe((filiais) => {
      this.opcoesFilial.set([
        { label: 'Todas as minhas filiais', value: '' },
        ...filiais.map((f) => ({ label: `${f.codigo} - ${f.nome}`, value: f.codigo })),
      ]);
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
    this.carregando.set(true);
    this.api
      .funcionarios({
        ...this.filtro,
        busca: this.filtro.busca?.trim(),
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
