const fichas = new Map([
  ['A-1001', ['Aceite 1 L', 'Botella de un litro de aceite vegetal para cocinar.']],
  ['A-1002', ['Arroz 1 kg', 'Arroz blanco en bolsa de un kilogramo.']],
  ['A-1003', ['Frijol 1 kg', 'Frijol seco en grano, en presentación de un kilogramo.']],
  ['A-1004', ['Azúcar 1 kg', 'Azúcar granulada en bolsa de un kilogramo.']],
  ['A-1005', ['Huevo 12 pzas', 'Cartón con una docena de huevos.']],
  ['L-2001', ['Leche entera 1 L', 'Leche entera en envase de un litro.']],
  ['L-2002', ['Queso panela 400 g', 'Queso panela en pieza de 400 gramos.']],
  ['B-3001', ['Refresco 2 L', 'Refresco de cola en botella de dos litros.']],
  ['B-3002', ['Agua 1.5 L', 'Agua natural en botella de un litro y medio.']],
  ['C-4001', ['Detergente 1 kg', 'Detergente en polvo para ropa, en presentación de un kilogramo.']],
  ['C-4002', ['Cloro 1 L', 'Cloro doméstico en botella de un litro.']],
  ['S-5001', ['Papas fritas 45 g', 'Bolsa individual de papas fritas de 45 gramos.']],
]);

function fichaEjemplo(codigo) {
  const ficha = fichas.get(codigo);
  if (!ficha) return null;
  const [nombre, descripcion] = ficha;
  return { nombre, descripcion, imagen: '/imagenes/productos/' + codigo + '.webp' };
}

module.exports = fichaEjemplo;
