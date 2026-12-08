# Abarrotes La Esquina

Punto de venta de Roberto Francisco Delgado Flores para la materia Aplicaciones Web Escalables. El catálogo es público. El personal registra las compras de mostrador, los movimientos de inventario y los cortes de caja en el área privada.

[Abrir la tienda en vivo](https://abarrotes-la-esquina.srv1793738.hstgr.cloud/) · [Acceso del personal](https://abarrotes-la-esquina.srv1793738.hstgr.cloud/login)

## Documentos de entrega

| Documento | Para consultar | Para editar |
| --- | --- | --- |
| Especificación del proyecto | [PDF](docs/entrega/Especificacion-del-proyecto-Abarrotes-La-Esquina.pdf) | [Word](docs/entrega/Especificacion-del-proyecto-Abarrotes-La-Esquina.docx) |
| Memoria técnica | [PDF](docs/entrega/Memoria-tecnica-Abarrotes-La-Esquina.pdf) | [Word](docs/entrega/Memoria-tecnica-Abarrotes-La-Esquina.docx) |

[Guion de exposición y arquitectura del sistema (PDF)](docs/entrega/Guion-para-presentar-Abarrotes-La-Esquina.pdf)

## Abrir la tienda

Se necesita Node.js 24. Desde la carpeta de este README, con Docker Desktop en ejecución en Windows o macOS, o Docker Engine con Compose en Linux, ejecuta lo siguiente.

```sh
docker compose up -d --wait
npm run preparar
npm run datos
npm start
```

Abre [la tienda](http://127.0.0.1:3000) y mantén la terminal abierta. La preparación instala dependencias, crea una clave JWT local y compila Angular. La carga inicial crea 12 productos, 5 categorías, 3 proveedores, 3 clientes y 3 cuentas cuando la base está vacía. Si ya tiene datos, los conserva.

En los siguientes arranques basta con `docker compose up -d --wait` y `npm start`. Para detener la aplicación presiona Ctrl+C y ejecuta `docker compose down`. El volumen conserva los datos.

### Con MongoDB instalado en macOS o Linux

Si tienes el ejecutable `mongod` de MongoDB Community 8 en el PATH o en `.local/mongodb/bin/`, puedes utilizar el arranque local. Esta opción inicia un replica set en el puerto 27018, con sus datos en `.local/datos-mongo/`. Docker Compose usa su propio volumen y el mismo puerto. Elige una modalidad para cada instalación.

```sh
npm run preparar
npm run local
```

Para volver a abrir la tienda, ejecuta `npm run local`. Para cerrarla, presiona Ctrl+C y ejecuta `npm run mongo:detener`.

## Cuentas de demostración local

| Rol | Correo | Contraseña |
| --- | --- | --- |
| Administrador | admin@laesquina.com | Admin1234 |
| Cajero | cajero@laesquina.com | Cajero1234 |
| Auxiliar | auxiliar@laesquina.com | Auxiliar1234 |

## Probar una venta y un corte

1. Entra como cajero, abre **Mi turno y corte** y registra un fondo de $100.
2. En **Punto de venta**, busca `A-1001` y agrega un aceite. Con los datos iniciales cuesta $35 en oferta. Puedes elegir un cliente o vender al público general.
3. Registra un pago de $50 y pulsa **Cobrar**. El ticket muestra un cambio de $15 y la existencia del aceite baja de 24 a 23.
4. Abre **Mi turno y corte**. Si fue la única venta, el efectivo esperado es $135. Al contar esa cantidad y cerrar, la diferencia es $0.
5. Entra como administrador y revisa **Historial de cortes** y **Reportes**. Para ensayar una cancelación, hazla desde **Ventas** antes de cerrar el turno. La cancelación devuelve el producto al inventario y ajusta el corte.

## Verificar la entrega

| Comando | Alcance |
| --- | --- |
| `npm run build` | Genera la aplicación de producción que sirve Express. |
| `npm test` | Ejecuta las pruebas del backend y de los componentes Angular. |
| `npm run prueba` | Prueba la API y las operaciones concurrentes con MongoDB en ejecución. |
| `npm run verificar` | Inicia MongoDB con Docker, prepara una instalación, ejecuta las pruebas anteriores y recorre la aplicación con Chromium. |
| `npm run verificar -- --mongo-iniciado` | Ejecuta la misma verificación usando un replica set que ya está en marcha. |

La primera preparación y la instalación de Chromium necesitan internet. La suite de integración prepara y limpia la base exclusiva `abarrotes_pruebas`. Las capturas del recorrido se guardan en `.local/evidencias/`.

## Documentación

Los requisitos, roles, modelos y reglas de operación se resumen en [la correspondencia con la propuesta](docs/estado-del-proyecto.md). Las rutas, permisos y filtros se describen en [la referencia de la API](docs/api.md).

Puedes configurar `HOST`, `PORT`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRA` y `ZONA_HORARIA` mediante el entorno o `backend/.env`. La configuración local usa `127.0.0.1` y la zona horaria de Ciudad de México. Las ventas usan transacciones y requieren MongoDB con replica set o un clúster fragmentado.
