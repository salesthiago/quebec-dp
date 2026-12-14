import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { environment } from '../../environments/environment';
import { Filial, Funcionario, Pagina, Perfil, Usuario, UsuarioForm } from './models';

export interface FiltroFuncionarios {
  busca?: string;
  filial?: string;
  situacao?: string;
  page?: number;
  pageSize?: number;
}

/** Chamadas ao WSRESTFUL PortalDP. */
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
