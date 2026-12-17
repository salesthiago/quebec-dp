import { DatePipe } from '@angular/common';
import { Component, input } from '@angular/core';

import { decimal, reais, salario } from '../../core/dinheiro';
import { Holerite } from '../../core/models';
import { mesAno } from './competencia';

/** Recibo de pagamento. O mesmo desenho serve para a tela e para o papel. */
@Component({
  selector: 'app-recibo',
  imports: [DatePipe],
  template: `
    @let h = holerite();
    <header>
      <div>
        <strong>{{ h.empresa }}</strong>
        <span>CNPJ {{ h.cnpj }}</span>
      </div>
      <div class="direita">
        <strong>Recibo de pagamento</strong>
        <span>{{ h.roteiro.descricao || h.roteiro.codigo }}, {{ mesAno(h.competencia) }}</span>
        @if (h.semana && h.semana !== '01') {
          <span>Semana {{ h.semana }}</span>
        }
      </div>
    </header>

    <dl>
      <div class="dois">
        <dt>Funcionário</dt>
        <dd>{{ h.matricula }} - {{ h.nome }}</dd>
      </div>
      <div>
        <dt>Função</dt>
        <dd>{{ h.funcao || '-' }}</dd>
      </div>
      <div>
        <dt>Admissão</dt>
        <dd>{{ h.admissao | date: 'dd/MM/yyyy' }}</dd>
      </div>
      <div class="dois">
        <dt>Centro de custo</dt>
        <dd>{{ h.centroCusto.codigo }} - {{ h.centroCusto.descricao }}</dd>
      </div>
      <div>
        <dt>Filial</dt>
        <dd>{{ h.filial }}</dd>
      </div>
      <div>
        <dt>Salário</dt>
        <dd>{{ salario(h.salario, h.categoria) }}</dd>
      </div>
    </dl>

    <table>
      <thead>
        <tr>
          <th>Cód.</th>
          <th>Descrição</th>
          <th class="num">Referência</th>
          <th class="num">Proventos</th>
          <th class="num">Descontos</th>
        </tr>
      </thead>
      <tbody>
        @for (v of h.proventos; track v.codigo) {
          <tr>
            <td>{{ v.codigo }}</td>
            <td>{{ v.descricao }}</td>
            <td class="num">{{ v.referencia ? decimal(v.referencia) : '' }}</td>
            <td class="num">{{ decimal(v.valor) }}</td>
            <td></td>
          </tr>
        }
        @for (v of h.descontos; track v.codigo) {
          <tr>
            <td>{{ v.codigo }}</td>
            <td>{{ v.descricao }}</td>
            <td class="num">{{ v.referencia ? decimal(v.referencia) : '' }}</td>
            <td></td>
            <td class="num">{{ decimal(v.valor) }}</td>
          </tr>
        }
      </tbody>
      <tfoot>
        <tr>
          <td colspan="3">Totais</td>
          <td class="num">{{ decimal(h.totalProventos) }}</td>
          <td class="num">{{ decimal(h.totalDescontos) }}</td>
        </tr>
      </tfoot>
    </table>

    <div class="liquido">
      <span>
        @if (h.pagamento) {
          Pago em {{ h.pagamento | date: 'dd/MM/yyyy' }}
        }
        @if (h.banco || h.conta) {
          <br />Banco {{ h.banco || '-' }}, conta {{ h.conta || '-' }}
        }
      </span>
      <strong>Líquido {{ reais(h.liquido) }}</strong>
    </div>

    @if (h.bases.length) {
      <dl class="bases">
        @for (v of h.bases; track v.codigo) {
          <div>
            <dt>{{ v.descricao }}</dt>
            <dd>{{ decimal(v.valor) }}</dd>
          </div>
        }
      </dl>
    }

    <p class="assinatura">
      <span>Recebi o valor acima em ____/____/______</span>
      <span class="linha">Assinatura do funcionário</span>
    </p>
  `,
  styles: `
    :host {
      display: block;
      padding: 20px;
      border: 1px solid #b9c2b4;
      background: #fff;
      color: #1c2421;
      font-size: 13px;
      line-height: 1.4;
    }
    header {
      display: flex;
      gap: 8px 24px;
      justify-content: space-between;
      padding-bottom: 12px;
      border-bottom: 2px solid #37472f;
    }
    header strong,
    header span {
      display: block;
    }
    header strong {
      font-size: 15px;
    }
    .direita {
      flex-shrink: 0;
      text-align: right;
    }
    dl {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px 16px;
      margin: 12px 0;
    }
    .dois {
      grid-column: span 2;
    }
    dt {
      color: #55605a;
      font-size: 11px;
    }
    dd {
      margin: 0;
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th {
      border-bottom: 1px solid #55605a;
      font-weight: 600;
      text-align: left;
    }
    th,
    td {
      padding: 4px 6px;
    }
    tbody tr {
      border-bottom: 1px solid #e3e8e0;
    }
    tfoot td {
      border-top: 1px solid #55605a;
      font-weight: 600;
    }
    .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .liquido {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 24px;
      align-items: center;
      justify-content: space-between;
      margin: 12px 0;
      padding: 10px 12px;
      border: 1px solid #37472f;
    }
    .liquido strong {
      font-size: 17px;
    }
    .bases dd {
      font-variant-numeric: tabular-nums;
    }
    .assinatura {
      display: flex;
      flex-wrap: wrap;
      gap: 32px;
      align-items: flex-end;
      justify-content: space-between;
      margin: 36px 0 0;
    }
    .linha {
      min-width: 260px;
      padding-top: 4px;
      border-top: 1px solid #1c2421;
      text-align: center;
    }
    @media screen and (max-width: 600px) {
      :host {
        padding: 12px;
        overflow-x: auto;
        font-size: 12px;
      }
      header {
        flex-wrap: wrap;
      }
      th,
      td {
        padding: 4px 3px;
      }
      dl {
        grid-template-columns: repeat(2, 1fr);
      }
      .direita {
        text-align: left;
      }
      .linha {
        min-width: 0;
        width: 100%;
      }
    }
    @media print {
      :host {
        padding: 0;
        border: 0;
        break-after: page;
      }
      :host(:last-child) {
        break-after: auto;
      }
      /* cabe a razão social em uma linha do A4 */
      header strong {
        font-size: 13.5px;
      }
      tr,
      .liquido,
      .assinatura {
        break-inside: avoid;
      }
    }
  `,
})
export class Recibo {
  readonly holerite = input.required<Holerite>();

  readonly mesAno = mesAno;
  readonly decimal = decimal;
  readonly reais = reais;
  readonly salario = salario;
}
