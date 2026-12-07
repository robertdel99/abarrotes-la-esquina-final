const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('../.local/pruebas/node_modules/playwright');

const base = process.env.API_URL || 'http://127.0.0.1:3000';
const evidencias = path.join(__dirname, '..', '.local', 'evidencias');

assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(new URL(base).hostname),
  'La prueba debe ejecutarse contra la aplicación local con su base de prueba.');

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
    assert.deepEqual(errores, [], 'Se encontraron errores de JavaScript en el navegador.');
    console.log('Navegador correcto: catálogo, búsqueda, páginas, detalle, sesión, venta, cancelación, inventario, corte y móvil.');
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
