import { MarcaTienda } from '../marca-tienda/marca-tienda';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { InfoTienda } from '../../interfaces';
import { AuthService } from '../../services/auth.service';
import { PublicoService } from '../../services/publico.service';

@Component({
  selector: 'app-layout-publico',
  imports: [MarcaTienda, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './layout-publico.html',
  styleUrl: './layout-publico.css',
})
export class LayoutPublico {
  private auth = inject(AuthService);
  private publico = inject(PublicoService);
  private router = inject(Router);
  private ruta = toSignal(this.router.events.pipe(
    filter((evento) => evento instanceof NavigationEnd),
    map((evento) => this.router.parseUrl(evento.urlAfterRedirects)),
  ), { initialValue: this.router.parseUrl(this.router.url) });

  abierto = signal(false);
  autenticado = computed(() => this.auth.autenticado());
  rutaInicio = computed(() => this.auth.rutaInicio());
  enCatalogo = computed(() => this.ruta().root.children['primary']?.segments[0]?.path === 'catalogo');
  enOfertas = computed(() => this.enCatalogo() && this.ruta().queryParams['ofertas'] === 'true');
  tienda = signal<InfoTienda | null>(null);
  cargandoTienda = signal(true);

  constructor() { this.cargarTienda(); }

  cargarTienda(): void {
    this.cargandoTienda.set(true);
    this.publico.tienda().subscribe({
      next: (t) => { this.tienda.set(t); this.cargandoTienda.set(false); },
      error: () => this.cargandoTienda.set(false),
    });
  }

  onMenuClick(): void { this.abierto.update((valor) => !valor); }

  onEnlaceClick(): void { this.abierto.set(false); }
}
