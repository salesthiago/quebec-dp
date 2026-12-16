import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  CodigoDescricao,
  Documento,
  DocumentoForm,
  Filial,
  Funcionario,
  ItemSolicitacao,
  Pagina,
  Perfil,
  PerfilForm,
  Produto,
  SolicitacaoIncluida,
  TipoDocumento,
  Usuario,
  UsuarioForm,
} from './models';

export interface FiltroFuncionarios {
  busca?: string;
  filial?: string;
  situacao?: string;
  page?: number;
  pageSize?: number;
}

/** Chamadas ao backend do portal. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  // --- Cadastros de apoio ---
  filiais(): Observable<Filial[]> {
    return this.http.get<Pagina<Filial>>(`${this.api}/filiais`).pipe(map((r) => r.items));
  }

  perfis(): Observable<Perfil[]> {
    return this.http.get<Pagina<Perfil>>(`${this.api}/perfis`).pipe(map((r) => r.items));
  }

  incluirPerfil(p: PerfilForm): Observable<unknown> {
    return this.http.post(`${this.api}/perfis`, p);
  }

  alterarPerfil(p: PerfilForm): Observable<unknown> {
    return this.http.put(`${this.api}/perfis`, p);
  }

  // --- Funcionários ---
  funcionarios(filtro: FiltroFuncionarios): Observable<Pagina<Funcionario>> {
    let params = new HttpParams();
    for (const [chave, valor] of Object.entries(filtro)) {
      if (valor !== undefined && valor !== null && valor !== '') {
        params = params.set(chave, String(valor));
      }
    }
    return this.http.get<Pagina<Funcionario>>(`${this.api}/funcionarios`, { params });
  }

  // --- Documentos do funcionário ---
  tiposDocumento(): Observable<TipoDocumento[]> {
    return this.http
      .get<Pagina<TipoDocumento>>(`${this.api}/tiposDocumento`)
      .pipe(map((r) => r.items));
  }

  documentos(filial: string, matricula: string): Observable<Documento[]> {
    return this.http
      .get<Pagina<Documento>>(`${this.api}/documentos`, { params: { filial, matricula } })
      .pipe(map((r) => r.items));
  }

  arquivo(filial: string, matricula: string, objeto: string): Observable<Blob> {
    return this.http.get(`${this.api}/arquivo`, {
      params: { filial, matricula, objeto },
      responseType: 'blob',
    });
  }

  incluirDocumento(d: DocumentoForm): Observable<unknown> {
    return this.http.post(`${this.api}/documentos`, d);
  }

  // --- Solicitação de compra ---
  produtos(filial: string, busca: string): Observable<Produto[]> {
    return this.http
      .get<Pagina<Produto>>(`${this.api}/compras/produtos`, { params: { filial, busca } })
      .pipe(map((r) => r.items));
  }

  armazens(filial: string): Observable<CodigoDescricao[]> {
    return this.http
      .get<Pagina<CodigoDescricao>>(`${this.api}/compras/armazens`, { params: { filial } })
      .pipe(map((r) => r.items));
  }

  centrosCusto(filial: string): Observable<CodigoDescricao[]> {
    return this.http
      .get<Pagina<CodigoDescricao>>(`${this.api}/compras/centrosCusto`, { params: { filial } })
      .pipe(map((r) => r.items));
  }

  incluirSolicitacao(filial: string, itens: ItemSolicitacao[]): Observable<SolicitacaoIncluida> {
    return this.http.post<SolicitacaoIncluida>(`${this.api}/compras/solicitacoes`, {
      filial,
      itens,
    });
  }

  // --- Usuários do portal (perfil ADM) ---
  usuarios(): Observable<Usuario[]> {
    return this.http.get<Pagina<Usuario>>(`${this.api}/usuarios`).pipe(map((r) => r.items));
  }

  incluirUsuario(u: UsuarioForm): Observable<Usuario> {
    return this.http.post<Usuario>(`${this.api}/usuarios`, u);
  }

  alterarUsuario(u: Partial<UsuarioForm> & { login: string }): Observable<Usuario> {
    return this.http.put<Usuario>(`${this.api}/usuarios`, u);
  }
}
