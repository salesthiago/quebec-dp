import { DatePipe } from '@angular/common';
import { Component, OnInit, ViewChild, computed, inject, input, signal } from '@angular/core';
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
  PoSelectOption,
  PoTableAction,
  PoTableColumn,
  PoTableModule,
} from '@po-ui/ng-components';

import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Documento, Funcionario, TipoDocumento } from '../../core/models';
import { MAX_ARQUIVO, extensao, lerBase64, prepararArquivo } from './arquivo';

interface LinhaDocumento extends Documento {
  tipoTexto: string;
  validadeSituacao: string;
  origemTexto: string;
}

const EXTENSOES_PADRAO = ['pdf', 'jpg', 'jpeg', 'png'];
const DIAS_AVISO = 30;

/** Documentos de um funcionário: lista, abertura e envio. */
@Component({
  selector: 'app-documentos',
  imports: [DatePipe, FormsModule, PoPageModule, PoTableModule, PoModalModule, PoFieldModule],
  template: `
    <po-page-default
      [p-title]="funcionario()?.nome ?? 'Documentos do funcionário'"
      [p-breadcrumb]="trilha"
      [p-actions]="acoesPagina"
    >
      <section class="pq-cartao">
        <dl class="ficha">
          <div>
            <dt>Matrícula</dt>
            <dd>{{ matricula() }}</dd>
          </div>
          <div>
            <dt>Filial</dt>
            <dd>{{ filial() }} {{ funcionario()?.nomeFilial }}</dd>
          </div>
          @if (funcionario(); as f) {
            <div>
              <dt>Função</dt>
              <dd>{{ f.funcao.descricao || '-' }}</dd>
            </div>
            <div>
              <dt>Centro de custo</dt>
              <dd>{{ f.centroCusto.descricao || '-' }}</dd>
            </div>
            <div>
              <dt>Admissão</dt>
              <dd>{{ (f.admissao | date: 'dd/MM/yyyy') || '-' }}</dd>
            </div>
            <div>
              <dt>Situação</dt>
              <dd>{{ f.situacao.descricao === 'Ferias' ? 'Férias' : f.situacao.descricao }}</dd>
            </div>
          }
        </dl>
      </section>

      <section class="pq-cartao">
        <po-table
          [p-columns]="colunas"
          [p-items]="linhas()"
          [p-actions]="acoesLinha"
          [p-loading]="carregando()"
          [p-hide-columns-manager]="true"
          [p-literals]="{ noData: semDados() }"
        />
      </section>
    </po-page-default>

    <po-modal
      #modal
      p-title="Anexar documento"
      [p-primary-action]="enviarAcao"
      [p-secondary-action]="cancelarAcao"
      [p-click-out]="false"
    >
      <form class="po-row">
        <po-select
          class="po-md-12"
          name="tipo"
          p-label="Tipo de documento"
          p-required
          [p-options]="opcoesTipo()"
          [ngModel]="tipo()"
          (ngModelChange)="tipo.set($event)"
        />

        <div class="po-md-12">
          <label
            class="soltar"
            [class.soltar-ativo]="arrastando()"
            (dragover)="$event.preventDefault(); arrastando.set(true)"
            (dragleave)="arrastando.set(false)"
            (drop)="soltar($event)"
          >
            <input type="file" name="arquivo" [accept]="aceitos()" (change)="escolher($event)" />
            @if (arquivo(); as a) {
              <strong>{{ a.name }}</strong>
              <span>{{ tamanho(a.size) }}. Clique para trocar</span>
            } @else {
              <strong>Escolha o arquivo ou arraste para cá</strong>
              <span>{{ extensoes().join(', ').toUpperCase() }}, até 3 MB. Fotos são reduzidas</span>
            }
          </label>
        </div>

        <po-datepicker
          class="po-md-6"
          name="dataDocumento"
          p-label="Data do documento"
          p-required
          p-format="dd/mm/yyyy"
          [(ngModel)]="dataDocumento"
        />
        <po-datepicker
          class="po-md-6"
          name="dataValidade"
          p-label="Validade"
          p-format="dd/mm/yyyy"
          p-clean
          [p-required]="exigeValidade()"
          [p-optional]="!exigeValidade()"
          [(ngModel)]="dataValidade"
        />
        <po-input
          class="po-md-12"
          name="descricao"
          p-label="Descrição"
          [p-optional]="true"
          [p-maxlength]="100"
          [(ngModel)]="descricao"
        />

        @if (erro()) {
          <p class="po-md-12 pq-erro" role="alert">{{ erro() }}</p>
        }
      </form>
    </po-modal>
  `,
  styles: `
    .ficha {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 16px 24px;
      margin: 0;
    }
    .ficha dt {
      color: var(--pq-grafite);
      font-size: 0.8125rem;
    }
    .ficha dd {
      margin: 2px 0 0;
      color: var(--pq-musgo-escuro);
      font-weight: 600;
    }
    .soltar {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 4px;
      align-items: center;
      margin: 8px 0 20px;
      padding: 24px 16px;
      border: 1.5px dashed var(--pq-folha);
      border-radius: var(--pq-raio);
      background: var(--pq-limao-sutil);
      color: var(--pq-grafite);
      text-align: center;
      overflow-wrap: anywhere;
      cursor: pointer;
    }
    .soltar strong {
      color: var(--pq-musgo);
    }
    .soltar-ativo,
    .soltar:hover {
      background: var(--pq-limao-claro);
    }
    .soltar:focus-within {
      outline: 2px solid var(--pq-musgo);
      outline-offset: 2px;
    }
    /* escondido só à vista: continua acessível pelo teclado */
    .soltar input {
      position: absolute;
      width: 1px;
      height: 1px;
      opacity: 0;
    }
  `,
})
export class Documentos implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly notificacao = inject(PoNotificationService);

  /** Parâmetros da rota. */
  readonly filial = input.required<string>();
  readonly matricula = input.required<string>();

  @ViewChild('modal', { static: true }) modal!: PoModalComponent;

  readonly funcionario = signal<Funcionario | null>(null);
  readonly documentos = signal<Documento[]>([]);
  readonly tipos = signal<TipoDocumento[]>([]);
  readonly carregando = signal(false);
  readonly falhou = signal(false);

  // --- Formulário ---
  readonly tipo = signal('');
  readonly arquivo = signal<File | null>(null);
  readonly arrastando = signal(false);
  readonly erro = signal('');
  dataDocumento = '';
  dataValidade = '';
  descricao = '';

  private readonly tipoEscolhido = computed(() =>
    this.tipos().find((t) => t.codigo === this.tipo()),
  );
  readonly exigeValidade = computed(() => !!this.tipoEscolhido()?.exigeValidade);
  readonly extensoes = computed(() => this.tipoEscolhido()?.extensoes ?? EXTENSOES_PADRAO);
  readonly aceitos = computed(() =>
    this.extensoes()
      .map((e) => `.${e}`)
      .join(','),
  );
  readonly opcoesTipo = computed<PoSelectOption[]>(() =>
    this.tipos().map((t) => ({ label: t.descricao, value: t.codigo })),
  );
  readonly semDados = computed(() =>
    this.falhou() ? 'Não foi possível carregar os documentos' : 'Nenhum documento anexado',
  );

  readonly linhas = computed<LinhaDocumento[]>(() =>
    this.documentos().map((d) => ({
      ...d,
      tipoTexto: d.tipo.descricao || d.tipo.codigo || 'Sem tipo',
      descricao: d.descricao || d.nomeArquivo,
      validadeSituacao: situacaoValidade(d.dataValidade),
      origemTexto: d.origem === 'PROTHEUS' ? 'Protheus' : 'Portal',
    })),
  );

  readonly trilha: PoBreadcrumb = {
    items: [{ label: 'Funcionários', link: '/funcionarios' }, { label: 'Documentos' }],
  };

  readonly colunas: PoTableColumn[] = [
    { property: 'tipoTexto', label: 'Tipo', width: '200px' },
    { property: 'descricao', label: 'Descrição' },
    { property: 'dataDocumento', label: 'Data', type: 'date', width: '115px' },
    { property: 'dataValidade', label: 'Validade', type: 'date', width: '115px' },
    {
      property: 'validadeSituacao',
      label: 'Situação',
      type: 'label',
      width: '130px',
      labels: [
        { value: 'VALIDO', label: 'Válido', color: '#e6f2c8', textColor: '#37472f' },
        { value: 'VENCENDO', label: 'A vencer', color: '#fdf0cf', textColor: '#664b00' },
        { value: 'VENCIDO', label: 'Vencido', color: '#f9e0dd', textColor: '#8a231b' },
      ],
    },
    { property: 'origemTexto', label: 'Anexado pelo', width: '130px' },
  ];

  readonly acoesLinha: PoTableAction[] = [
    { label: 'Abrir', icon: 'an an-eye', action: (d: LinhaDocumento) => this.abrir(d) },
  ];

  readonly acoesPagina: PoPageAction[] = [
    ...(this.auth.temPermissao('DOC_ANEXAR')
      ? [{ label: 'Anexar documento', icon: 'an an-paperclip', action: () => this.novo() }]
      : []),
    { label: 'Atualizar', icon: 'an an-arrows-clockwise', action: () => this.carregar() },
  ];

  readonly enviarAcao: PoModalAction = { label: 'Anexar', action: () => this.enviar() };
  readonly cancelarAcao: PoModalAction = { label: 'Cancelar', action: () => this.modal.close() };

  ngOnInit(): void {
    this.carregar();
    this.api
      .funcionarios({ filial: this.filial(), busca: this.matricula(), situacao: 'TODOS' })
      .subscribe({
        next: (r) =>
          this.funcionario.set(r.items.find((f) => f.matricula === this.matricula()) ?? null),
        // a mensagem já aparece pelo interceptor; os documentos seguem sem a ficha
        error: () => undefined,
      });
  }

  carregar(): void {
    this.carregando.set(true);
    this.api.documentos(this.filial(), this.matricula()).subscribe({
      next: (lista) => {
        this.documentos.set(lista);
        this.falhou.set(false);
        this.carregando.set(false);
      },
      error: () => {
        this.falhou.set(true);
        this.carregando.set(false);
      },
    });
  }

  // --- Abertura ---
  /** PDF e imagem abrem em outra aba; o resto baixa. */
  abrir(d: LinhaDocumento): void {
    const visualiza = EXTENSOES_PADRAO.includes(extensao(d.nomeArquivo));
    // A aba abre já no clique: depois da resposta o navegador bloquearia como pop-up
    const aba = visualiza ? window.open('', '_blank') : null;
    if (aba) {
      aba.document.title = d.nomeArquivo;
      aba.document.body.textContent = 'Abrindo o documento...';
    }

    this.api.arquivo(this.filial(), this.matricula(), d.objeto).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        if (aba) {
          aba.location.replace(url);
        } else {
          const link = document.createElement('a');
          link.href = url;
          link.download = d.nomeArquivo;
          link.click();
        }
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: () => aba?.close(),
    });
  }

  // --- Envio ---
  novo(): void {
    this.tipo.set('');
    this.arquivo.set(null);
    this.erro.set('');
    this.dataDocumento = hoje();
    this.dataValidade = '';
    this.descricao = '';
    if (this.tipos().length) {
      this.modal.open();
      return;
    }
    this.api.tiposDocumento().subscribe({
      next: (tipos) => {
        this.tipos.set(tipos);
        if (tipos.length) this.modal.open();
        else this.notificacao.warning('Nenhum tipo de documento cadastrado no Protheus');
      },
      error: () => undefined,
    });
  }

  escolher(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    if (campo.files?.[0]) this.arquivo.set(campo.files[0]);
    campo.value = ''; // permite escolher de novo o mesmo arquivo
    this.erro.set('');
  }

  soltar(evento: DragEvent): void {
    evento.preventDefault();
    this.arrastando.set(false);
    const solto = evento.dataTransfer?.files[0];
    if (solto) this.arquivo.set(solto);
    this.erro.set('');
  }

  tamanho(bytes: number): string {
    return bytes >= 1024 * 1024
      ? `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
      : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  private validar(): string {
    const a = this.arquivo();
    if (!this.tipo()) return 'Escolha o tipo de documento';
    if (!a) return 'Escolha o arquivo';
    if (!this.extensoes().includes(extensao(a.name))) {
      return `Este tipo aceita só ${this.extensoes().join(', ').toUpperCase()}`;
    }
    if (!this.dataDocumento) return 'Informe a data do documento';
    if (this.exigeValidade() && !this.dataValidade) return 'Este tipo exige a data de validade';
    if (this.dataValidade && this.dataValidade < this.dataDocumento) {
      return 'A validade não pode ser anterior à data do documento';
    }
    return '';
  }

  async enviar(): Promise<void> {
    if (this.enviarAcao.loading) return;
    const problema = this.validar();
    this.erro.set(problema);
    const original = this.arquivo();
    if (problema || !original) return;

    this.ocupado(true);
    let nomeArquivo: string;
    let conteudo: string;
    try {
      const pronto = await prepararArquivo(original, this.extensoes());
      if (pronto.size > MAX_ARQUIVO) {
        this.erro.set(`Arquivo com ${this.tamanho(pronto.size)}. O limite é 3 MB`);
        this.ocupado(false);
        return;
      }
      nomeArquivo = pronto.name;
      conteudo = await lerBase64(pronto);
    } catch {
      this.erro.set('Não foi possível ler o arquivo');
      this.ocupado(false);
      return;
    }
    if (!conteudo) {
      this.erro.set('O arquivo está vazio');
      this.ocupado(false);
      return;
    }

    this.api
      .incluirDocumento({
        filial: this.filial(),
        matricula: this.matricula(),
        tipo: this.tipo(),
        descricao: this.descricao?.trim() ?? '',
        dataDocumento: this.dataDocumento,
        dataValidade: this.dataValidade ?? '',
        nomeArquivo,
        conteudo,
      })
      .subscribe({
        next: () => {
          this.ocupado(false);
          this.modal.close();
          this.notificacao.success('Documento anexado');
          this.carregar();
        },
        error: () => {
          this.ocupado(false);
          // sem resposta, o Protheus pode ter gravado: a lista mostra, e evita o envio em dobro
          this.erro.set('O envio falhou. Confira na lista se o documento entrou antes de repetir');
          this.carregar();
        },
      });
  }

  private ocupado(sim: boolean): void {
    this.enviarAcao.loading = sim;
    this.cancelarAcao.disabled = sim;
  }
}

/** Data local em AAAA-MM-DD (toISOString usaria UTC e viraria o dia à noite). */
function hoje(somarDias = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + somarDias);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}

function situacaoValidade(validade: string): string {
  if (!validade) return '';
  if (validade < hoje()) return 'VENCIDO';
  return validade <= hoje(DIAS_AVISO) ? 'VENCENDO' : 'VALIDO';
}
