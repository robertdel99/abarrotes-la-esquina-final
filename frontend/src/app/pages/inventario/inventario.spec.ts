import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AuthService } from '../../services/auth.service';
import { Inventario } from './inventario';

describe('historial de inventario', () => {
  let http: HttpTestingController;
  let vista: ComponentFixture<Inventario>;
  const ruta = '/api/inventario/movimientos';

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Inventario],
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: AuthService, useValue: { tieneRol: () => true } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    vista = TestBed.createComponent(Inventario);
    vista.detectChanges();
    http.expectOne('/api/productos').flush([]);
    http.expectOne('/api/proveedores').flush([]);
  });

  afterEach(() => http.verify());

  it('mantiene los filtros durante la paginación e ignora respuestas de búsquedas anteriores', () => {
    const inicial = http.expectOne(req => req.url === ruta && req.params.get('pagina') === '1');
    const inventario = vista.componentInstance;
    inventario.filtros.controls.tipo.setValue('entrada', { emitEvent: false });
    inventario.cargarMovimientos(2);
    const segunda = http.expectOne(req => req.url === ruta && req.params.get('pagina') === '2');
    expect(segunda.request.params.get('tipo')).toBe('entrada');
    expect(segunda.request.params.get('limite')).toBe('25');
    segunda.flush({ movimientos: [], total: 76, paginas: 4, pagina: 2 });
    inicial.flush({ movimientos: [], total: 90, paginas: 4, pagina: 1 });
    expect(inventario.pagina()).toBe(2);
    expect(inventario.total()).toBe(76);
  });

  it('señala un rango invertido sin pedir ni mostrar resultados anteriores', () => {
    const inicial = http.expectOne(req => req.url === ruta);
    const inventario = vista.componentInstance;
    inventario.filtros.patchValue({ desde: '2026-12-08', hasta: '2026-12-07' }, { emitEvent: false });
    inventario.onFiltrosSubmit();
    http.expectNone(req => req.url === ruta);
    inicial.flush({ movimientos: [], total: 10, paginas: 1, pagina: 1 });
    vista.detectChanges();
    expect(vista.nativeElement.textContent).toContain('La fecha final debe ser igual o posterior');
    expect(inventario.cargandoMovimientos()).toBe(false);
  });
});
