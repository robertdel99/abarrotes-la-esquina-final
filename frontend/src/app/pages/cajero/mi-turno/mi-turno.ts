import { Component, OnInit, WritableSignal, computed, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { Turno, Venta } from '../../../interfaces';
import { TurnosService } from '../../../services/turnos.service';
import { VentasService } from '../../../services/ventas.service';
import { NotificacionesService } from '../../../services/notificaciones.service';
import { Confirmar } from '../../../components/confirmar/confirmar';
import { redondear, validarEfectivo } from '../../../utils/redondear';

const formatoDinero = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

@Component({
  selector: 'app-mi-turno',
  imports: [ReactiveFormsModule, CurrencyPipe, DatePipe, RouterLink, Confirmar],
  templateUrl: './mi-turno.html',
  styleUrl: './mi-turno.css',
})
export class MiTurno implements OnInit {
  cargando: WritableSignal<boolean> = signal(true);
  errorCarga = signal(false);
  enviando: WritableSignal<boolean> = signal(false);
  turno: WritableSignal<Turno | null> = signal(null);
  corte: WritableSignal<Turno | null> = signal(null);
  confirmandoCierre: WritableSignal<boolean> = signal(false);
  mensajeCierre: WritableSignal<string> = signal('');
  ventasRecientes = signal<Venta[] | null>(null);
  errorVentas = signal(false);

  efectivoEsperado = computed(() => {
    const t = this.turno();
    return t ? redondear(t.fondoInicial + t.totalVendido) : 0;
  });

  formAbrir = inject(FormBuilder).nonNullable.group({
    fondoInicial: [null as number | null, [Validators.required, Validators.min(0), validarEfectivo]],
  });

  formCerrar = inject(FormBuilder).nonNullable.group({
    efectivoContado: [null as number | null, [Validators.required, Validators.min(0), validarEfectivo]],
  });

  private contado = toSignal(this.formCerrar.controls.efectivoContado.valueChanges, { initialValue: null });
  diferenciaConteo = computed(() => {
    const valor = this.contado();
    return valor === null || this.formCerrar.controls.efectivoContado.invalid
      ? null : redondear(valor - this.efectivoEsperado());
  });
  private turnosService = inject(TurnosService);
  private ventasService = inject(VentasService);
  private notificaciones = inject(NotificacionesService);

  ngOnInit(): void {
    this.cargarTurno();
  }

  onAbrirSubmit(): void {
    if (this.enviando() || this.cargando() || this.errorCarga() || this.turno()) return;
    if (this.formAbrir.invalid) {
      this.formAbrir.markAllAsTouched();
      return;
    }
    const fondo = Number(this.formAbrir.getRawValue().fondoInicial);
    this.enviando.set(true);
    this.turnosService.abrir(fondo).subscribe({
      next: (t) => {
        this.turno.set(t);
        this.ventasRecientes.set([]);
        this.errorVentas.set(false);
        this.corte.set(null);
        this.formAbrir.reset();
        this.enviando.set(false);
        this.notificaciones.exito('Turno abierto');
      },
      error: () => this.enviando.set(false),
    });
  }

  onCerrarSubmit(): void {
    if (this.enviando() || !this.turno()) return;
    if (this.formCerrar.invalid) {
      this.formCerrar.markAllAsTouched();
      return;
    }
    const contado = Number(this.formCerrar.getRawValue().efectivoContado);
    this.mensajeCierre.set(
      `Efectivo contado: ${formatoDinero.format(contado)}. Efectivo esperado: ${formatoDinero.format(this.efectivoEsperado())}. ` +
        'Una vez cerrado, el turno ya no se puede modificar. ¿Deseas cerrarlo?',
    );
    this.confirmandoCierre.set(true);
  }

  onConfirmarCierreClick(): void {
    const t = this.turno();
    if (!t || this.enviando() || this.formCerrar.invalid) return;
    this.confirmandoCierre.set(false);
    const contado = Number(this.formCerrar.getRawValue().efectivoContado);
    this.enviando.set(true);
    this.turnosService.cerrar(t._id, contado).subscribe({
      next: (cerrado) => {
        this.corte.set(cerrado);
        this.turno.set(null);
        this.formCerrar.reset();
        this.enviando.set(false);
        this.notificaciones.exito('Turno cerrado; corte de caja registrado');
      },
      error: () => this.enviando.set(false),
    });
  }

  onCancelarDialogoClick(): void {
    this.confirmandoCierre.set(false);
  }

  onNuevoTurnoClick(): void {
    this.corte.set(null);
  }

  cargarTurno(): void {
    this.cargando.set(true);
    this.errorCarga.set(false);
    this.turnosService.actual().subscribe({
      next: (t) => {
        this.turno.set(t);
        if (t) this.cargarVentas(t._id);
        this.cargando.set(false);
      },
      error: () => {
        this.errorCarga.set(true);
        this.cargando.set(false);
      },
    });
  }

  cargarVentas(turno: string): void {
    this.ventasRecientes.set(null);
    this.errorVentas.set(false);
    this.ventasService.listar({ turno, limite: 3 }).subscribe({
      next: ventas => this.ventasRecientes.set(ventas),
      error: () => this.errorVentas.set(true),
    });
  }

  articulos(venta: Venta): number {
    return venta.renglones.reduce((suma, r) => suma + r.cantidad, 0);
  }

  cliente(venta: Venta): string {
    const c = venta.cliente;
    return c && typeof c === 'object' ? `${c.nombre} ${c.apellidos}`.trim() : 'Público en general';
  }

  mostrarError(control: AbstractControl): boolean {
    return control.invalid && (control.touched || control.dirty);
  }

  claseDiferencia(diferencia: number | null): string {
    if (diferencia === null || diferencia === 0) return 'text-success';
    return diferencia < 0 ? 'text-danger' : 'text-primary-emphasis';
  }

  textoDiferencia(diferencia: number | null): string {
    if (diferencia === null || diferencia === 0) return 'La caja cuadra';
    return diferencia < 0 ? 'Faltante' : 'Sobrante';
  }
}
