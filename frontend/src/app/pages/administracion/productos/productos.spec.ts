import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Productos } from './productos';
import { Producto, Rol } from '../../../interfaces';
import { AuthService } from '../../../services/auth.service';

const leche: Producto = {
  _id: 'leche', codigo: 'LEC01', nombre: 'Leche', descripcion: '', categoria: 'lacteos',
  proveedor: 'proveedor-1', precioVenta: 25, precioCompra: 15, unidadMedida: 'litro',
  existencia: 5, existenciaMinima: 1, imagen: '', activo: true, enOferta: false,
  precioOferta: null,
};

describe('administración de productos', () => {
  let http: HttpTestingController;
  let vista: ComponentFixture<Productos>;
  let productos: Productos;
  const rol = signal<Rol>('administrador');

  beforeEach(() => {
    rol.set('administrador');
    TestBed.configureTestingModule({
      imports: [Productos],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { tieneRol: (...roles: Rol[]) => roles.includes(rol()) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    vista = TestBed.createComponent(Productos);
    productos = vista.componentInstance;
    vista.detectChanges();
    http.expectOne((req) => req.url === '/api/productos').flush([]);
    http.expectOne('/api/categorias').flush([]);
    http.expectOne('/api/proveedores').flush([]);
  });

  afterEach(() => http.verify());

  function buscar(texto: string) {
    productos.filtros.controls.buscar.setValue(texto, { emitEvent: false });
    productos.onBuscarSubmit();
    return http.expectOne((req) => req.url === '/api/productos' && req.params.get('buscar') === texto);
  }

  it('conserva la búsqueda más reciente cuando una respuesta anterior llega después', () => {
    const anterior = buscar('arroz');
    const actual = buscar('leche');
    actual.flush([leche]);
    anterior.flush([{ ...leche, _id: 'arroz', codigo: 'ARR01', nombre: 'Arroz' }]);
    expect(productos.productos().map((producto) => producto.nombre)).toEqual(['Leche']);
    expect(productos.cargando()).toBe(false);
    vista.detectChanges();
    expect(vista.nativeElement.textContent).toContain('Leche');
    expect(vista.nativeElement.textContent).not.toContain('Arroz');
  });

  it('mantiene la carga de la búsqueda vigente si falla una consulta anterior', () => {
    const anterior = buscar('arroz');
    const actual = buscar('leche');
    anterior.flush({}, { status: 503, statusText: 'No disponible' });
    expect(productos.cargando()).toBe(true);
    actual.flush([leche]);
    expect(productos.cargando()).toBe(false);
    expect(productos.productos()).toEqual([leche]);
  });

  it('acepta importes de dos decimales aunque su representación binaria no sea exacta', () => {
    for (const campo of ['precioCompra', 'precioVenta', 'precioOferta'] as const) {
      productos.form.controls[campo].setValue(0.29);
      expect(productos.form.controls[campo].valid).toBe(true);
    }
  });

  it('permite al cajero consultar precios y existencias sin acciones de escritura', () => {
    rol.set('cajero');
    productos.productos.set([leche]);
    vista.detectChanges();
    const pantalla = vista.nativeElement.textContent;
    expect(pantalla).toContain('Leche');
    expect(pantalla).toContain('Existencia');
    for (const accion of ['Nuevo producto', 'Editar', 'Eliminar', 'Acciones']) {
      expect(pantalla).not.toContain(accion);
    }
    productos.onNuevoClick();
    expect(productos.formularioAbierto()).toBe(false);
  });

  it('rechaza fracciones en las existencias y permite quitar una oferta con un precio inválido', () => {
    productos.onNuevoClick();
    productos.form.patchValue({ enOferta: true, precioOferta: 1.999, existencia: 1.5, existenciaMinima: 0.3 });
    expect(productos.form.controls.precioOferta.invalid).toBe(true);
    productos.form.controls.enOferta.setValue(false);
    expect(productos.form.controls.precioOferta.valid).toBe(true);
    expect(productos.form.controls.existencia.hasError('entero')).toBe(true);
    expect(productos.form.controls.existenciaMinima.hasError('entero')).toBe(true);
  });

  it('marca el precio con más de dos decimales y evita guardar el producto', () => {
    productos.onNuevoClick();
    productos.form.patchValue({
      codigo: 'LEC01', nombre: 'Leche', categoria: 'lacteos', proveedor: 'proveedor-1',
      precioCompra: 0.29, precioVenta: 2, enOferta: true, precioOferta: 0.29,
    });
    for (const campo of ['precioCompra', 'precioVenta', 'precioOferta'] as const) {
      productos.form.controls[campo].setValue(1.005);
      productos.onGuardarSubmit();
      expect(productos.form.controls[campo].invalid).toBe(true);
      expect(productos.mensajeDe(campo)).toBe('Usa como máximo dos decimales');
      http.expectNone((req) => req.method === 'POST');
      productos.form.controls[campo].setValue(campo === 'precioVenta' ? 2 : 0.29);
    }
    expect(productos.form.valid).toBe(true);
  });
});
