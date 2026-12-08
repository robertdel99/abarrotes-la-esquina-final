import { AbstractControl, ValidationErrors } from '@angular/forms';

export function validarEntero(control: AbstractControl): ValidationErrors | null {
  if (control.value === null || control.value === '') return null;
  return Number.isSafeInteger(control.value) ? null : { entero: true };
}
