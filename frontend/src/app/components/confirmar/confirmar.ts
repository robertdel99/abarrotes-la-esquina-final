import { afterRenderEffect, Component, ElementRef, input, output, viewChild } from '@angular/core';

@Component({
  selector: 'app-confirmar',
  imports: [],
  templateUrl: './confirmar.html',
  styleUrl: './confirmar.css',
})
export class Confirmar {
  abierto = input(false);
  titulo = input('Confirmar');
  mensaje = input('¿Deseas continuar?');
  textoAceptar = input('Aceptar');
  peligroso = input(false);
  aceptar = output<void>();
  cancelar = output<void>();

  private dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  constructor() {
    afterRenderEffect(() => {
      const dialogo = this.dialogo().nativeElement;
      if (this.abierto() && !dialogo.open) dialogo.showModal();
      if (!this.abierto() && dialogo.open) dialogo.close();
    });
  }

  onAceptarClick(): void {
    this.aceptar.emit();
  }

  onCancelarClick(): void {
    this.cancelar.emit();
  }

  onFondoClick(evento: MouseEvent): void {
    if (evento.target === this.dialogo().nativeElement) this.onCancelarClick();
  }
}
