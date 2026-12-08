import { Component, input, linkedSignal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Producto } from '../../../interfaces';
import { nombreDe } from '../../../utils/nombre-de';

@Component({
  selector: 'app-tarjeta-producto',
  imports: [CurrencyPipe, RouterLink],
  templateUrl: './tarjeta-producto.html',
  styleUrl: './tarjeta-producto.css',
})
export class TarjetaProducto {
  producto = input.required<Producto>();
  desdeOfertas = input(false);
  imagenRota = linkedSignal({ source: () => this.producto().imagen, computation: () => false });
  nombreDe = nombreDe;
}
