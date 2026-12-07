import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AuthService } from '../../services/auth.service';
import { Reportes } from './reportes';

describe('reportes', () => {
  let http: HttpTestingController;
  let vista: ComponentFixture<Reportes>;
  let administrador: boolean;

  beforeEach(() => {
    administrador = true;
    TestBed.configureTestingModule({
      imports: [Reportes],
      providers: [provideHttpClient(), provideHttpClientTesting(),
        { provide: AuthService, useValue: { tieneRol: () => administrador } }],
    });
    http = TestBed.inject(HttpTestingController);
    vista = TestBed.createComponent(Reportes);
  });

  afterEach(() => http.verify());

  function responder(total = 120) {
    http.expectOne((r) => r.url === '/api/reportes/ventas').flush({
      totalVentas: total, numeroTickets: total ? 2 : 0, ticketPromedio: total / 2,
      porDia: total ? [{ fecha: '2026-01-01', total, tickets: 2 }] : [],
    });
    http.expectOne((r) => r.url === '/api/reportes/productos-mas-vendidos').flush([]);
    http.expectOne((r) => r.url === '/api/reportes/ventas-por-categoria').flush([]);
    vista.detectChanges();
  }

  it('muestra el fallo al actualizar y conserva identificado el resultado anterior', () => {
    vista.detectChanges();
    responder();
    const anterior = vista.componentInstance.rangoAplicado();
    vista.componentInstance.formulario.setValue({ desde: '2026-01-01', hasta: '2026-01-31' });
    vista.componentInstance.cargarReportes();
    const pedidos = http.match((r) => r.url.startsWith('/api/reportes/'));
    pedidos.find((r) => r.request.url.endsWith('/ventas'))!.flush({}, { status: 503, statusText: 'Sin conexión' });
    expect(pedidos.filter((r) => !r.request.url.endsWith('/ventas')).every((r) => r.cancelled)).toBe(true);
    vista.detectChanges();
    expect(vista.componentInstance.cargando()).toBe(false);
    expect(vista.componentInstance.resumen()?.totalVentas).toBe(120);
    expect(vista.componentInstance.rangoAplicado()).toEqual(anterior);
    expect(vista.nativeElement.querySelector('[role="alert"]').textContent).toContain('última consulta');
    vista.nativeElement.querySelector('[role="alert"] button').click();
    responder(0);
    expect(vista.nativeElement.querySelector('[role="alert"]')).toBeNull();
    expect(vista.componentInstance.rangoAplicado()?.desde).toBe('2026-01-01');
    expect(vista.nativeElement.textContent).toContain('Sin ventas en el periodo.');
  });

  it('no envía rangos invertidos ni fechas que no existen', () => {
    vista.detectChanges();
    responder();
    for (const rango of [{ desde: '2026-02-01', hasta: '2026-01-31' },
      { desde: '2026-02-30', hasta: '2026-03-01' }]) {
      vista.componentInstance.formulario.setValue(rango);
      vista.componentInstance.cargarReportes();
      expect(vista.componentInstance.formulario.invalid).toBe(true);
      http.expectNone((r) => r.url.startsWith('/api/reportes/'));
    }
  });

  it('un usuario sin permiso no consulta reportes', () => {
    administrador = false;
    vista.detectChanges();
    vista.componentInstance.cargarReportes();
    http.expectNone((r) => r.url.startsWith('/api/reportes/'));
    expect(vista.nativeElement.textContent).toContain('Sólo el administrador');
  });
});
