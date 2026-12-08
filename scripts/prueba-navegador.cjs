const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const base = require('../backend/scripts/entorno-pruebas')();
const { chromium } = require('../.local/pruebas/node_modules/playwright');

const evidencias = path.join(__dirname, '..', '.local', 'evidencias');

function respuesta(page, metodo, ruta) {
  return page.waitForResponse((res) =>
    new URL(res.url()).pathname === ruta && res.request().method() === metodo);
}

async function consultar(page, metodo, ruta, accion, estado = 200) {
  const [res] = await Promise.all([respuesta(page, metodo, ruta), accion()]);
  assert.equal(res.status(), estado, `${metodo} ${ruta}`);
  return res.json();
}

async function sinDesbordamiento(page, pantalla) {
  const medida = await page.evaluate(() => ({
    contenido: document.documentElement.scrollWidth,
    ventana: window.innerWidth,
  }));
  assert.ok(medida.contenido <= medida.ventana + 1,
    `${pantalla} tiene desbordamiento horizontal (${medida.contenido}/${medida.ventana}).`);
}

async function captura(page, nombre) {
  await page.screenshot({ path: path.join(evidencias, `${nombre}.png`), fullPage: true });
}

async function iniciarSesion(page, correo, contrasena, destinos) {
  await page.getByRole('button', { name: 'Salir', exact: true }).click();
  await page.getByRole('heading', { name: 'Iniciar sesión', exact: true }).waitFor();
  await page.getByLabel('Correo', { exact: true }).fill(correo);
  await page.getByLabel('Contraseña', { exact: true }).fill(contrasena);
  const pendientes = destinos.map((ruta) => respuesta(page, 'GET', ruta));
  const sesion = await consultar(page, 'POST', '/api/auth/login', () =>
    page.getByRole('button', { name: 'Entrar', exact: true }).click());
  const datos = await Promise.all(pendientes.map(async (pendiente) => {
    const res = await pendiente;
    assert.equal(res.status(), 200, res.url());
    return res.json();
  }));
  return { sesion, datos };
}

async function guardarConLista(page, metodo, ruta, accion, rutaLista, estado = 200) {
  const pendiente = respuesta(page, 'GET', rutaLista);
  const guardado = await consultar(page, metodo, ruta, accion, estado);
  const lista = await pendiente;
  assert.equal(lista.status(), 200, rutaLista);
  return { guardado, lista: await lista.json() };
}

function fila(page, texto) {
  return page.getByRole('row').filter({ has: page.getByRole('cell', { name: texto, exact: true }) });
}

async function revisarAdministracion(page, venta, turno) {
  const rutasReportes = [
    '/api/reportes/ventas', '/api/reportes/productos-mas-vendidos', '/api/reportes/ventas-por-categoria',
  ];
  const { sesion, datos: reportes } = await iniciarSesion(
    page, 'admin@laesquina.com', 'Admin1234', rutasReportes);
  assert.equal(sesion.usuario.rol, 'administrador');
  await page.getByRole('heading', { name: 'Reportes', exact: true }).waitFor();
  assert.equal(reportes[0].totalVentas, 0, 'El reporte no debe incluir la venta cancelada.');
  assert.equal(reportes[0].numeroTickets, 0);
  assert.deepEqual(reportes[1], []);
  assert.deepEqual(reportes[2], []);

  const dia = new Intl.DateTimeFormat('en-CA', {
    timeZone: process.env.ZONA_HORARIA || 'America/Mexico_City',
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(venta.fecha));
  await page.getByLabel('Desde', { exact: true }).fill('2026-12-08');
  await page.getByLabel('Hasta', { exact: true }).fill('2026-12-07');
  await page.getByText('La fecha "desde" no puede ser posterior a "hasta"', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Actualizar', exact: true }).isDisabled(), true);
  await page.getByLabel('Desde', { exact: true }).fill(dia);
  await page.getByLabel('Hasta', { exact: true }).fill(dia);
  const consultas = rutasReportes.map((ruta) => respuesta(page, 'GET', ruta));
  await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
  const reportesFiltrados = [];
  for (const pendiente of consultas) {
    const res = await pendiente;
    assert.equal(res.status(), 200);
    assert.equal(new URL(res.url()).searchParams.get('desde'), dia);
    assert.equal(new URL(res.url()).searchParams.get('hasta'), dia);
    reportesFiltrados.push(await res.json());
  }
  assert.equal(reportesFiltrados[0].totalVentas, 0);
  assert.equal(reportesFiltrados[0].numeroTickets, 0);
  assert.deepEqual(reportesFiltrados[1], []);
  assert.deepEqual(reportesFiltrados[2], []);
  const diaVisible = dia.split('-').reverse().join('/');
  await page.getByText(`Del ${diaVisible} al ${diaVisible}`, { exact: true }).waitFor();
  await page.getByText('Sin ventas en el periodo.', { exact: true }).first().waitFor();
  await sinDesbordamiento(page, 'reportes de administrador');
  await captura(page, 'reportes');

  const cortes = await consultar(page, 'GET', '/api/turnos', () =>
    page.getByRole('link', { name: 'Historial de cortes', exact: true }).click());
  const corte = cortes.find((t) => t._id === turno._id);
  assert.ok(corte);
  assert.equal(corte.estado, 'cerrado');
  assert.equal(corte.diferencia, 0);
  await page.getByRole('cell', { name: 'Cerrado', exact: true }).waitFor();

  await consultar(page, 'GET', '/api/usuarios', () =>
    page.getByRole('link', { name: 'Usuarios', exact: true }).click());
  const propia = fila(page, 'admin@laesquina.com');
  assert.equal(await propia.getByRole('button', { name: 'Desactivar', exact: true }).isDisabled(), true);
  assert.equal(await propia.getByRole('button', { name: 'Eliminar', exact: true }).isDisabled(), true);
  await propia.getByRole('button', { name: 'Editar', exact: true }).click();
  assert.equal(await page.locator('#usuario-rol').isDisabled(), true);
  assert.equal(await page.getByLabel('Cuenta activa', { exact: true }).isDisabled(), true);
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();

  const correo = 'auxiliar.navegador@example.com';
  const contrasena = 'Pruebas1234';
  await page.locator('#usuario-nombre').fill('Operador');
  await page.locator('#usuario-apellidos').fill('Navegador');
  await page.locator('#usuario-correo').fill(correo);
  await page.locator('#usuario-contrasena').fill(contrasena);
  await page.locator('#usuario-rol').selectOption('auxiliar');
  const { guardado: usuario, lista: usuarios } = await guardarConLista(
    page, 'POST', '/api/usuarios', () =>
      page.getByRole('button', { name: 'Crear usuario', exact: true }).click(), '/api/usuarios', 201);
  assert.equal(usuario.rol, 'auxiliar');
  assert.ok(usuarios.some((u) => u._id === usuario._id && u.correo === correo));
  await fila(page, correo).getByRole('button', { name: 'Editar', exact: true }).click();
  await page.locator('#usuario-nombre').fill('Operador actualizado');
  const { guardado: editado } = await guardarConLista(page, 'PUT', `/api/usuarios/${usuario._id}`, () =>
    page.getByRole('button', { name: 'Guardar cambios', exact: true }).click(), '/api/usuarios');
  assert.equal(editado.nombre, 'Operador actualizado');
  const { guardado: inactivo } = await guardarConLista(page, 'PUT', `/api/usuarios/${usuario._id}`, () =>
    fila(page, correo).getByRole('button', { name: 'Desactivar', exact: true }).click(), '/api/usuarios');
  assert.equal(inactivo.activo, false);
  await fila(page, correo).getByText('Inactivo', { exact: true }).waitFor();
  const accesoInactivo = await page.request.post(`${base}/api/auth/login`, {
    data: { correo, contrasena },
  });
  assert.equal(accesoInactivo.status(), 403, 'Una cuenta desactivada no debe iniciar sesión.');
  const { guardado: activo } = await guardarConLista(page, 'PUT', `/api/usuarios/${usuario._id}`, () =>
    fila(page, correo).getByRole('button', { name: 'Activar', exact: true }).click(), '/api/usuarios');
  assert.equal(activo.activo, true);
  await fila(page, correo).getByText('Activo', { exact: true }).waitFor();
  await captura(page, 'usuarios');

  await consultar(page, 'GET', '/api/productos', () =>
    page.getByRole('link', { name: 'Productos', exact: true }).click());
  await page.getByRole('button', { name: 'Nuevo producto', exact: true }).click();
  const formulario = page.locator('.modal').locator('form');
  await formulario.getByLabel('Código', { exact: true }).fill('PR-9001');
  await formulario.getByLabel('Nombre', { exact: true }).fill('Producto de prueba navegador');
  await formulario.getByLabel('Categoría', { exact: true }).selectOption({ label: 'Abarrotes' });
  await formulario.getByLabel('Proveedor', { exact: true }).selectOption({ label: 'Distribuidora Potosina' });
  await formulario.getByLabel('Precio de compra', { exact: true }).fill('0.29');
  await formulario.getByLabel('Precio de venta', { exact: true }).fill('1.005');
  await formulario.getByLabel('Existencia inicial', { exact: true }).fill('2');
  await formulario.getByLabel('Existencia mínima', { exact: true }).fill('3');
  let altasInvalidas = 0;
  const contarAlta = (req) => {
    if (req.method() === 'POST' && new URL(req.url()).pathname === '/api/productos') altasInvalidas++;
  };
  page.on('request', contarAlta);
  await formulario.getByRole('button', { name: 'Crear producto', exact: true }).click();
  await formulario.getByText('Usa como máximo dos decimales', { exact: true }).waitFor();
  page.off('request', contarAlta);
  assert.equal(altasInvalidas, 0, 'El formulario no debe enviar precios de tres decimales.');
  await formulario.getByLabel('Precio de venta', { exact: true }).fill('1.99');
  await formulario.getByLabel('En oferta', { exact: true }).check();
  await formulario.getByLabel('Precio de oferta', { exact: true }).fill('1.49');
  const { guardado: producto, lista: productos } = await guardarConLista(
    page, 'POST', '/api/productos', () =>
      formulario.getByRole('button', { name: 'Crear producto', exact: true }).click(), '/api/productos', 201);
  assert.equal(producto.precioCompra, 0.29);
  assert.equal(producto.existencia, 2);
  assert.equal(producto.enOferta, true);
  assert.ok(productos.some((p) => p._id === producto._id));
  await fila(page, producto.codigo).getByRole('button', { name: 'Editar', exact: true }).click();
  assert.equal(await formulario.getByLabel('Existencia', { exact: true }).isDisabled(), true);
  await formulario.getByLabel('Descripción', { exact: true }).fill('Producto registrado desde la prueba de navegador.');
  await formulario.getByLabel('Precio de oferta', { exact: true }).fill('1.39');
  const { guardado: actualizado } = await guardarConLista(page, 'PUT', `/api/productos/${producto._id}`, () =>
    formulario.getByRole('button', { name: 'Guardar cambios', exact: true }).click(), '/api/productos');
  assert.equal(actualizado.precioOferta, 1.39);
  assert.equal(actualizado.existencia, 2);
  await fila(page, producto.codigo).getByText('Oferta', { exact: true }).waitFor();
  await sinDesbordamiento(page, 'productos de administrador');
  await captura(page, 'productos');
  return { usuario: { ...usuario, correo, contrasena }, producto: actualizado };
}

async function revisarAuxiliar(page, usuario, producto) {
  const { sesion, datos } = await iniciarSesion(page, usuario.correo, usuario.contrasena, ['/api/productos']);
  assert.equal(sesion.usuario.rol, 'auxiliar');
  assert.equal(sesion.usuario.nombre, 'Operador actualizado');
  assert.ok(datos[0].some((p) => p._id === producto._id));
  await page.getByRole('heading', { name: 'Productos', exact: true }).waitFor();
  for (const nombre of ['Usuarios', 'Reportes', 'Punto de venta', 'Ventas', 'Clientes', 'Historial de cortes']) {
    assert.equal(await page.getByRole('link', { name: nombre, exact: true }).count(), 0, nombre);
  }
  for (const ruta of ['/usuarios', '/reportes', '/punto-de-venta']) {
    await consultar(page, 'GET', '/api/productos', () => page.goto(ruta));
    await page.waitForURL('**/productos');
    await page.getByRole('heading', { name: 'Productos', exact: true }).waitFor();
  }
  const headers = { Authorization: `Bearer ${sesion.token}` };
  for (const ruta of ['/api/usuarios', '/api/reportes/ventas', '/api/ventas']) {
    const res = await page.request.get(`${base}${ruta}`, { headers });
    assert.equal(res.status(), 403, `El auxiliar no debe acceder a ${ruta}.`);
  }
  const borrado = await page.request.delete(`${base}/api/productos/${producto._id}`, { headers });
  assert.equal(borrado.status(), 403, 'El auxiliar no debe eliminar productos.');
  const renglon = fila(page, producto.codigo);
  assert.equal(await renglon.getByRole('button', { name: 'Eliminar', exact: true }).count(), 0);
  await renglon.getByRole('button', { name: 'Editar', exact: true }).click();
  const formulario = page.locator('.modal').locator('form');
  assert.equal(await formulario.getByLabel('En oferta', { exact: true }).count(), 0);
  assert.equal(await formulario.getByLabel('Activo', { exact: true }).count(), 0);
  await formulario.getByLabel('Nombre', { exact: true }).fill('Producto revisado por auxiliar');
  await formulario.getByLabel('Precio de venta', { exact: true }).fill('1.89');
  const { guardado: editado } = await guardarConLista(page, 'PUT', `/api/productos/${producto._id}`, () =>
    formulario.getByRole('button', { name: 'Guardar cambios', exact: true }).click(), '/api/productos');
  assert.equal(editado.nombre, 'Producto revisado por auxiliar');
  assert.equal(editado.precioVenta, 1.89);
  assert.equal(editado.precioOferta, 1.39);
  assert.equal(editado.enOferta, true);

  await consultar(page, 'GET', '/api/inventario/movimientos', () =>
    page.getByRole('link', { name: 'Inventario', exact: true }).click());
  await page.getByRole('button', { name: 'Registrar movimiento', exact: true }).click();
  await page.locator('#r-producto').selectOption(producto._id);
  await page.getByLabel('Tipo de movimiento', { exact: true }).selectOption('entrada');
  await page.getByLabel('Cantidad', { exact: true }).fill('4');
  await page.locator('#r-proveedor').selectOption(
    typeof producto.proveedor === 'object' ? producto.proveedor._id : producto.proveedor);
  await page.locator('#r-motivo').fill('Entrada de prueba navegador');
  const { guardado: entrada } = await guardarConLista(page, 'POST', '/api/inventario/movimientos', () =>
    page.locator('form').getByRole('button', { name: 'Registrar movimiento', exact: true }).click(),
  '/api/inventario/movimientos', 201);
  assert.equal(entrada.existenciaAnterior, 2);
  assert.equal(entrada.existenciaNueva, 6);
  await page.getByRole('cell', { name: 'Entrada de prueba navegador', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Registrar movimiento', exact: true }).click();
  await page.locator('#r-producto').selectOption(producto._id);
  await page.getByLabel('Tipo de movimiento', { exact: true }).selectOption('merma');
  await page.getByLabel('Cantidad', { exact: true }).fill('5');
  await page.locator('form').getByRole('button', { name: 'Registrar movimiento', exact: true }).click();
  await page.getByText('El motivo es obligatorio para salidas y mermas.', { exact: true }).waitFor();
  await page.locator('#r-motivo').fill('Merma de prueba navegador');
  const { guardado: merma } = await guardarConLista(page, 'POST', '/api/inventario/movimientos', () =>
    page.locator('form').getByRole('button', { name: 'Registrar movimiento', exact: true }).click(),
  '/api/inventario/movimientos', 201);
  assert.equal(merma.existenciaAnterior, 6);
  assert.equal(merma.existenciaNueva, 1);
  const bajos = await consultar(page, 'GET', '/api/inventario/bajos', () =>
    page.getByRole('button', { name: 'Existencias bajas', exact: true }).click());
  assert.equal(bajos.find((p) => p._id === producto._id)?.existencia, 1);
  await page.getByRole('cell', { name: producto.codigo, exact: true }).waitFor();
  await page.setViewportSize({ width: 375, height: 812 });
  await sinDesbordamiento(page, 'inventario móvil del auxiliar');
  await captura(page, 'inventario-auxiliar-movil');
  await page.setViewportSize({ width: 1366, height: 900 });
  const guardados = await consultar(page, 'GET', '/api/productos', () =>
    page.getByRole('link', { name: 'Productos', exact: true }).click());
  const persistido = guardados.find((p) => p._id === producto._id);
  assert.equal(persistido.existencia, 1);
  assert.equal(persistido.nombre, 'Producto revisado por auxiliar');
  const recargados = await consultar(page, 'GET', '/api/productos', () => page.reload());
  assert.equal(recargados.find((p) => p._id === producto._id).existencia, 1);

  await page.getByRole('link', { name: 'Mi cuenta', exact: true }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Laura');
  const perfil = await consultar(page, 'PUT', '/api/auth/perfil', () =>
    page.getByRole('button', { name: 'Guardar', exact: true }).click());
  assert.equal(perfil.nombre, 'Laura');
  await page.getByLabel('Contraseña actual', { exact: true }).fill(usuario.contrasena);
  await page.getByLabel('Nueva contraseña', { exact: true }).fill('OtraClave123');
  await page.getByLabel('Confirmar nueva contraseña', { exact: true }).fill('OtraClave123');
  await consultar(page, 'PUT', '/api/auth/perfil', () =>
    page.getByRole('button', { name: 'Cambiar contraseña', exact: true }).click());
  await iniciarSesion(page, usuario.correo, 'OtraClave123', ['/api/productos']);

  const admin = await page.request.post('/api/auth/login', {
    data: { correo: 'admin@laesquina.com', contrasena: 'Admin1234' },
  });
  const adminHeaders = { Authorization: `Bearer ${(await admin.json()).token}` };
  const cambioRol = await page.request.put(`/api/usuarios/${usuario._id}`, {
    headers: adminHeaders, data: { rol: 'cajero' },
  });
  assert.equal(cambioRol.status(), 200);
  await page.goto('/inventario');
  await page.waitForURL('**/punto-de-venta');
  await page.getByRole('link', { name: 'Mi turno y corte', exact: true }).waitFor();
  assert.equal(await page.getByRole('link', { name: 'Inventario', exact: true }).count(), 0);
  const baja = await page.request.put(`/api/usuarios/${usuario._id}`, {
    headers: adminHeaders, data: { activo: false },
  });
  assert.equal(baja.status(), 200);
  await page.getByRole('link', { name: 'Mi cuenta', exact: true }).click();
  await page.waitForURL((url) => url.pathname === '/login' && url.searchParams.get('volverA') === '/cuenta');
}

async function main() {
  await fs.mkdir(evidencias, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ baseURL: base, viewport: { width: 1366, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));

  try {
    const primera = await consultar(page, 'GET', '/api/publico/productos', () => page.goto('/catalogo'));
    assert.equal(primera.total, 12);
    assert.equal(primera.productos.length, 8);
    await page.getByText('Página 1 de 2', { exact: true }).waitFor();
    await sinDesbordamiento(page, 'catálogo de escritorio');
    await captura(page, 'catalogo');

    const segunda = await consultar(page, 'GET', '/api/publico/productos', () =>
      page.getByRole('button', { name: 'Siguiente', exact: true }).click());
    assert.equal(segunda.pagina, 2);
    assert.equal(segunda.productos.length, 4);
    assert.equal(new Set([...primera.productos, ...segunda.productos].map((p) => p._id)).size, 12);
    await page.getByText('Página 2 de 2', { exact: true }).waitFor();
    const elegido = segunda.productos[0];
    await consultar(page, 'GET', `/api/publico/productos/${elegido._id}`, () =>
      page.getByRole('link', { name: elegido.nombre, exact: true }).click());
    await page.getByRole('heading', { name: elegido.nombre, exact: true }).waitFor();
    const regreso = await consultar(page, 'GET', '/api/publico/productos', () =>
      page.getByRole('link', { name: /Volver al catálogo/ }).first().click());
    assert.equal(regreso.pagina, 2);
    const recarga = await consultar(page, 'GET', '/api/publico/productos', () => page.reload());
    assert.equal(recarga.pagina, 2);

    const busqueda = page.getByRole('searchbox', { name: 'Buscar producto por nombre', exact: true });
    const filtrada = await consultar(page, 'GET', '/api/publico/productos', async () => {
      await busqueda.fill('Arroz');
      await busqueda.press('Enter');
    });
    assert.equal(filtrada.total, 1);
    assert.equal(filtrada.productos[0].codigo, 'A-1002');
    assert.equal(filtrada.pagina, 1);
    await page.getByRole('link', { name: 'Arroz 1 kg', exact: true }).waitFor();
    await page.setViewportSize({ width: 375, height: 812 });
    await sinDesbordamiento(page, 'catálogo móvil');
    await captura(page, 'catalogo-movil');
    await page.getByRole('button', { name: 'Menú', exact: true }).click();
    await page.getByRole('link', { name: 'Iniciar sesión', exact: true }).click();
    await page.getByRole('heading', { name: 'Iniciar sesión', exact: true }).waitFor();
    await sinDesbordamiento(page, 'inicio de sesión móvil');
    await page.setViewportSize({ width: 1366, height: 900 });

    await page.getByLabel('Correo', { exact: true }).fill('cajero@laesquina.com');
    await page.getByLabel('Contraseña', { exact: true }).fill('Cajero1234');
    const turnoInicial = respuesta(page, 'GET', '/api/turnos/actual');
    await consultar(page, 'POST', '/api/auth/login', () =>
      page.getByRole('button', { name: 'Entrar', exact: true }).click());
    const turnoSinAbrir = await turnoInicial;
    assert.equal(turnoSinAbrir.status(), 200);
    assert.equal(await turnoSinAbrir.json(), null, 'El cajero debe comenzar sin turno abierto.');
    await page.getByText('Necesitas abrir tu turno para vender.', { exact: true }).waitFor();
    assert.equal(await page.getByRole('link', { name: 'Usuarios', exact: true }).count(), 0);
    assert.equal(await page.getByRole('link', { name: 'Reportes', exact: true }).count(), 0);

    const catalogoInterno = await consultar(page, 'GET', '/api/productos', () =>
      page.getByRole('link', { name: 'Productos', exact: true }).click());
    assert.ok(catalogoInterno.some((producto) => producto.codigo === 'A-1001'));
    await page.getByRole('cell', { name: 'A-1001', exact: true }).waitFor();
    for (const nombre of ['Nuevo producto', 'Editar', 'Eliminar']) {
      assert.equal(await page.getByRole('button', { name: nombre, exact: true }).count(), 0);
    }

    await consultar(page, 'GET', '/api/turnos/actual', () =>
      page.getByRole('link', { name: 'Mi turno y corte', exact: true }).click());
    await page.getByLabel('Fondo inicial', { exact: true }).fill('100');
    const abierto = await consultar(page, 'POST', '/api/turnos/abrir', () =>
      page.getByRole('button', { name: 'Abrir turno', exact: true }).click(), 201);
    assert.equal(abierto.estado, 'abierto');

    const listaCaja = await consultar(page, 'GET', '/api/productos', () =>
      page.getByRole('link', { name: 'Punto de venta', exact: true }).click());
    const aceite = listaCaja.find((p) => p.codigo === 'A-1001');
    assert.ok(aceite && aceite.existencia > 0);
    const encontrados = await consultar(page, 'GET', '/api/productos', async () => {
      await page.getByLabel('Buscar producto', { exact: true }).fill('A-1001');
      await page.getByLabel('Buscar producto', { exact: true }).press('Enter');
    });
    assert.equal(encontrados.length, 1);
    await page.locator('.list-group-item').filter({ hasText: 'A-1001' })
      .getByRole('button', { name: 'Agregar', exact: true }).click();
    await page.getByLabel('Pago recibido', { exact: true }).fill('50');
    const trasCobrar = respuesta(page, 'GET', '/api/productos');
    const venta = await consultar(page, 'POST', '/api/ventas', () =>
      page.getByRole('button', { name: 'COBRAR', exact: true }).click(), 201);
    assert.equal(venta.total, 35);
    assert.equal(venta.cambio, 15);
    assert.equal(venta.renglones[0].cantidad, 1);
    const productosCobrados = await (await trasCobrar).json();
    assert.equal(productosCobrados.find((p) => p._id === aceite._id).existencia, aceite.existencia - 1);
    await page.getByRole('heading', { name: `Ticket ${venta.folio}`, exact: true }).waitFor();
    await captura(page, 'ticket');
    await page.getByRole('button', { name: 'Nueva venta', exact: true }).click();

    await consultar(page, 'GET', '/api/ventas', () =>
      page.getByRole('link', { name: 'Ventas', exact: true }).click());
    const renglon = page.getByRole('row').filter({ has: page.getByRole('cell', { name: venta.folio, exact: true }) });
    await renglon.getByRole('button', { name: 'Cancelar', exact: true }).click();
    const cancelada = await consultar(page, 'PUT', `/api/ventas/${venta._id}/cancelar`, () =>
      page.getByRole('dialog').getByRole('button', { name: 'Cancelar venta', exact: true }).click());
    assert.equal(cancelada.estado, 'cancelada');
    await renglon.getByText('Cancelada', { exact: true }).waitFor();
    const ventasPersistidas = await consultar(page, 'GET', '/api/ventas', () => page.reload());
    assert.equal(ventasPersistidas.find((v) => v._id === venta._id).estado, 'cancelada');
    const repuestos = await consultar(page, 'GET', '/api/productos', () =>
      page.getByRole('link', { name: 'Punto de venta', exact: true }).click());
    assert.equal(repuestos.find((p) => p._id === aceite._id).existencia, aceite.existencia);
    await page.getByRole('button', { name: 'Agregar', exact: true }).first().waitFor();
    await page.setViewportSize({ width: 375, height: 812 });
    await sinDesbordamiento(page, 'caja móvil');
    await captura(page, 'caja-movil');
    await page.getByRole('button', { name: 'Menú', exact: true }).click();

    const antesCorte = await consultar(page, 'GET', '/api/turnos/actual', () =>
      page.getByRole('link', { name: 'Mi turno y corte', exact: true }).click());
    assert.equal(antesCorte.totalVendido, 0);
    assert.equal(antesCorte.numeroTickets, 0);
    await page.getByLabel('Efectivo contado', { exact: true }).fill('100');
    await page.getByRole('button', { name: 'Cerrar turno', exact: true }).click();
    const cerrado = await consultar(page, 'PUT', `/api/turnos/${abierto._id}/cerrar`, () =>
      page.getByRole('dialog').getByRole('button', { name: 'Cerrar turno', exact: true }).click());
    assert.equal(cerrado.estado, 'cerrado');
    assert.equal(cerrado.efectivoEsperado, 100);
    assert.equal(cerrado.diferencia, 0);
    await page.getByText('Corte de caja realizado', { exact: true }).waitFor();
    await sinDesbordamiento(page, 'corte móvil');
    await captura(page, 'corte-movil');
    const alRecargar = await consultar(page, 'GET', '/api/turnos/actual', () => page.reload());
    assert.equal(alRecargar, null);
    await page.getByRole('button', { name: 'Abrir turno', exact: true }).waitFor();
    await page.setViewportSize({ width: 1366, height: 900 });
    const administracion = await revisarAdministracion(page, venta, cerrado);
    await revisarAuxiliar(page, administracion.usuario, administracion.producto);
    assert.deepEqual(errores, [], 'Se encontraron errores de JavaScript en el navegador.');
    console.log('Navegador correcto: catálogo, búsqueda, páginas, detalle, cajero, ventas, cancelación, cortes, administrador, usuarios, productos, ofertas, auxiliar, inventario, reportes, permisos y móvil.');
  } catch (err) {
    await captura(page, 'fallo').catch(() => {});
    throw err;
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
