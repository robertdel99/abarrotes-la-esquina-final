import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MiTurno } from './mi-turno';

describe('turno y corte', () => {
  let http: HttpTestingController;
  let vista: ComponentFixture<MiTurno>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MiTurno],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    vista = TestBed.createComponent(MiTurno);
    vista.detectChanges();
  });

  afterEach(() => http.verify());

  it('impide abrir un turno mientras se desconoce su estado y permite reintentar', () => {
    const componente = vista.componentInstance;
    http.expectOne('/api/turnos/actual').flush({}, { status: 503, statusText: 'No disponible' });
    vista.detectChanges();
    expect(vista.nativeElement.querySelector('form')).toBeNull();
    componente.formAbrir.controls.fondoInicial.setValue(100);
    componente.onAbrirSubmit();
    http.expectNone('/api/turnos/abrir');
    componente.cargarTurno();
    http.expectOne('/api/turnos/actual').flush(null);
    vista.detectChanges();
    expect(vista.nativeElement.textContent).toContain('No tienes un turno abierto');
    componente.onAbrirSubmit();
    componente.onAbrirSubmit();
    const abrir = http.expectOne('/api/turnos/abrir');
    expect(abrir.request.body.fondoInicial).toBe(100);
    abrir.flush({ _id: 'turno-1', estado: 'abierto', fondoInicial: 100, totalVendido: 50, numeroTickets: 1 });
    expect(componente.efectivoEsperado()).toBe(150);
  });

  it('registra el corte una sola vez y muestra la diferencia que devuelve el servidor', () => {
    const componente = vista.componentInstance;
    http.expectOne('/api/turnos/actual').flush({
      _id: 'turno-1', estado: 'abierto', fondoInicial: 100, totalVendido: 50, numeroTickets: 1,
    });
    componente.formCerrar.controls.efectivoContado.setValue(140);
    componente.onCerrarSubmit();
    expect(componente.confirmandoCierre()).toBe(true);
    componente.onConfirmarCierreClick();
    componente.onConfirmarCierreClick();
    const cerrar = http.expectOne('/api/turnos/turno-1/cerrar');
    expect(cerrar.request.body.efectivoContado).toBe(140);
    cerrar.flush({
      _id: 'turno-1', estado: 'cerrado', fondoInicial: 100, totalVendido: 50, numeroTickets: 1,
      efectivoEsperado: 150, efectivoContado: 140, diferencia: -10,
    });
    vista.detectChanges();
    expect(componente.turno()).toBeNull();
    expect(vista.nativeElement.textContent).toContain('Corte de caja realizado');
    expect(vista.nativeElement.textContent).toContain('Faltante');
  });
});
