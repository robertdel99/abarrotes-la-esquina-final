import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, shareReplay } from 'rxjs';
import { Categoria, InfoTienda, Producto } from '../interfaces';
import { aParams } from '../utils/params';
import { contextoSilencioso } from '../interceptors/http-context';

export interface PaginaCatalogo {
  productos: Producto[];
  total: number;
  pagina: number;
  paginas: number;
}

@Injectable({ providedIn: 'root' })
export class PublicoService {
  private base = '/api/publico';
  private http = inject(HttpClient);

  private infoTienda = this.http.get<InfoTienda>(`${this.base}/tienda`).pipe(shareReplay(1));

  tienda(): Observable<InfoTienda> {
    return this.infoTienda;
  }

  categorias(): Observable<Categoria[]> {
    return this.http.get<Categoria[]>(`${this.base}/categorias`);
  }

  productos(filtros: { buscar?: string; categoria?: string } = {}): Observable<Producto[]> {
    return this.http.get<Producto[]>(`${this.base}/productos`, { params: aParams(filtros) });
  }

  producto(id: string, silenciarErrores = false): Observable<Producto> {
    const opciones = { context: contextoSilencioso(silenciarErrores) };
    return this.http.get<Producto>(`${this.base}/productos/${id}`, opciones);
  }

  catalogo(filtros: { buscar: string; categoria: string; ofertas: boolean; disponibles: boolean; pagina: number }): Observable<PaginaCatalogo> {
    return this.http.get<PaginaCatalogo>(`${this.base}/productos`, { params: aParams(filtros) });
  }

  ofertas(): Observable<Producto[]> {
    return this.http.get<Producto[]>(`${this.base}/ofertas`);
  }
}
