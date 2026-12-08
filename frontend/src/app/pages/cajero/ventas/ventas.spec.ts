import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Ventas } from './ventas';
import { AuthService } from '../../../services/auth.service';

describe('filtros de ventas', () => {
  let http: HttpTestingController;
  let vista: ComponentFixture<Ventas>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Ventas],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: { tieneRol: () => true } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    vista = TestBed.createComponent(Ventas);
    vista.detectChanges();
    http.expectOne('/api/ventas').flush([]);
  });

  afterEach(() => http.verify());

  it('filtra el turno que el administrador abre desde su corte', async () => {
    await TestBed.inject(Router).navigate([], { queryParams: { turno: 'turno-1' } });
    http.expectOne(r => r.url === '/api/ventas' && r.params.get('turno') === 'turno-1').flush([]);
    expect(vista.componentInstance.turnoConsultado()).toBe('turno-1');
  });

  it('consulta el día elegido en la zona de la tienda sin convertirlo a la zona del navegador', () => {
    vista.componentInstance.filtros.setValue({ desde: '2026-12-07', hasta: '2026-12-07' });
    vista.componentInstance.onBuscarSubmit();
    const consulta = http.expectOne((req) => req.url === '/api/ventas');
    expect(consulta.request.params.get('desde')).toBe('2026-12-07');
    expect(consulta.request.params.get('hasta')).toBe('2026-12-07');
    consulta.flush([]);
  });

  it('no envía un periodo invertido', () => {
    vista.componentInstance.filtros.setValue({ desde: '2026-12-08', hasta: '2026-12-07' });
    vista.componentInstance.onBuscarSubmit();
    http.expectNone((req) => req.url === '/api/ventas');
  });
});
