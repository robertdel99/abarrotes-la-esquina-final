import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PuntoDeVenta } from './punto-de-venta';
import { Producto, Turno, Venta } from '../../../interfaces';

const turno: Turno = {
  _id: 'turno-1', usuario: 'cajero-1', fechaApertura: '2026-12-07T12:00:00Z',
  fechaCierre: null, fondoInicial: 100, totalVendido: 0, numeroTickets: 0,
  efectivoEsperado: null, efectivoContado: null, diferencia: null, estado: 'abierto',
};
const producto: Producto = {
  _id: 'arroz', codigo: 'ARR01', nombre: 'Arroz', descripcion: '', categoria: 'despensa',
  proveedor: 'proveedor-1', precioVenta: 25, precioCompra: 15, unidadMedida: 'pieza',
  existencia: 2, existenciaMinima: 1, imagen: '', activo: true, enOferta: false,
  precioOferta: null,
};

describe('punto de venta', () => {
  let http: HttpTestingController;
  let vista: ComponentFixture<PuntoDeVenta>;
  let caja: PuntoDeVenta;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PuntoDeVenta],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    vista = TestBed.createComponent(PuntoDeVenta);
    caja = vista.componentInstance;
    vista.detectChanges();
  });

  afterEach(() => http.verify());

  function abrirCaja() {
    http.expectOne('/api/turnos/actual').flush(turno);
    http.expectOne((r) => r.url === '/api/productos').flush([producto]);
    vista.detectChanges();
  }

  it('distingue un fallo de conexión de un turno sin abrir', () => {
    http.expectOne('/api/turnos/actual').flush({}, { status: 503, statusText: 'No disponible' });
    vista.detectChanges();
    expect(vista.nativeElement.textContent).toContain('No se pudo consultar tu turno');
    expect(vista.nativeElement.textContent).not.toContain('Necesitas abrir tu turno para vender');
    caja.cargarTurno();
    abrirCaja();
    expect(caja.hayTurno()).toBe(true);
    expect(vista.nativeElement.querySelector('fieldset').disabled).toBe(false);
  });

  it('respeta las existencias, rechaza un pago insuficiente y evita repetir el cobro', () => {
    abrirCaja();
    caja.onAgregarClick(producto);
    caja.onAgregarClick(producto);
    caja.onAgregarClick(producto);
    expect(caja.articulos()).toBe(2);
    expect(caja.total()).toBe(50);
    caja.pagoControl.setValue(49);
    caja.cobrar();
    http.expectNone('/api/ventas');
    caja.pagoControl.setValue(100);
    caja.cobrar();
    caja.cobrar();
    const peticion = http.expectOne('/api/ventas');
    expect(peticion.request.body.renglones).toEqual([{ producto: 'arroz', cantidad: 2 }]);
    vista.detectChanges();
    expect(vista.nativeElement.querySelector('fieldset').disabled).toBe(true);
    const venta: Venta = {
      _id: 'venta-1', folio: 'V-000001', turno: 'turno-1', usuario: 'cajero-1', cliente: null,
      fecha: '2026-12-07T12:05:00Z', estado: 'registrada', total: 50, pagoRecibido: 100, cambio: 50,
      renglones: [{ producto: 'arroz', nombre: 'Arroz', precioUnitario: 25, cantidad: 2, subtotal: 50 }],
    };
    peticion.flush(venta);
    http.expectOne((r) => r.url === '/api/productos').flush([]);
    caja.cobrar();
    http.expectNone('/api/ventas');
    vista.detectChanges();
    expect(vista.nativeElement.textContent).toContain('Ticket V-000001');
    expect(caja.cambio()).toBe(50);
    caja.onNuevaVentaClick();
    expect(caja.renglones()).toEqual([]);
    expect(caja.pagoControl.value).toBeNull();
  });

  it('conserva el ticket cuando falla el cobro y permite corregirlo', () => {
    abrirCaja();
    caja.onAgregarClick(producto);
    caja.pagoControl.setValue(50);
    caja.cobrar();
    http.expectOne('/api/ventas').flush({}, { status: 409, statusText: 'Conflicto' });
    http.expectOne((r) => r.url === '/api/productos').flush([producto]);
    expect(caja.ventaRegistrada()).toBeNull();
    expect(caja.renglones()[0].cantidad).toBe(1);
    expect(caja.pagoControl.value).toBe(50);
    expect(caja.puedeCobrar()).toBe(true);
  });

  it('aplica una oferta de cero y valida el nombre del cliente antes de enviarlo', () => {
    abrirCaja();
    caja.onAgregarClick({ ...producto, enOferta: true, precioOferta: 0 });
    expect(caja.total()).toBe(0);
    caja.formCliente.controls.nombre.setValue('   ');
    caja.onSubmit();
    expect(caja.formCliente.controls.nombre.invalid).toBe(true);
    http.expectNone('/api/clientes');
  });
});
