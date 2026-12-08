import { Component } from '@angular/core';

@Component({
  selector: 'a[marcaTienda]',
  template: `
    <img src="/imagenes/marca.png" width="36" height="36" alt="" />
    <span><small>Abarrotes</small>La Esquina</span>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: .7rem;
      color: #183f30;
      text-decoration: none;
      font: bold 1.37rem/1.02 Georgia, serif;
    }
    small {
      display: block;
      font: 700 .58rem/1.5 system-ui, sans-serif;
      letter-spacing: .15em;
      text-transform: uppercase;
    }
  `,
})
export class MarcaTienda {}
