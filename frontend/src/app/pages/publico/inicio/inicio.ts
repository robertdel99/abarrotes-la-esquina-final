import { Component, OnInit, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { RouterLink } from '@angular/router';
import { Producto } from '../../../interfaces';
import { PublicoService } from '../../../services/publico.service';
import { TarjetaProducto } from '../tarjeta-producto/tarjeta-producto';

@Component({
  selector: 'app-inicio',
  imports: [RouterLink, TarjetaProducto],
  templateUrl: './inicio.html',
  styleUrl: './inicio.css',
})
export class Inicio implements OnInit {
  ofertas = signal<Producto[]>([]);
  cargandoOfertas = signal(true);
  errorOfertas = signal(false);
  private publico = inject(PublicoService);
  tienda = toSignal(this.publico.tienda().pipe(catchError(() => of(null))));

  ngOnInit(): void { this.cargarOfertas(); }

  cargarOfertas(): void {
    this.cargandoOfertas.set(true);
    this.errorOfertas.set(false);
    this.publico.ofertas().subscribe({
      next: (lista) => { this.ofertas.set(lista); this.cargandoOfertas.set(false); },
      error: () => { this.errorOfertas.set(true); this.cargandoOfertas.set(false); },
    });
  }
}
