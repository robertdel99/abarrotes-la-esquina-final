import type { AbstractControl, ValidationErrors } from '@angular/forms';

export function redondear(valor: number): number {
  return Math.round(valor * 100) / 100;
}

export function validarEfectivo(control: AbstractControl): ValidationErrors | null {
  const valor = control.value;
  if (valor == null) return null;
  return Number.isFinite(valor) && valor >= 0 && Number.isSafeInteger(Math.round(valor * 100))
    && valor === Number(valor.toFixed(2)) ? null : { efectivo: true };
}
