# API REST

Base local: `http://localhost:3000/api`. Todas las rutas responden JSON; los errores tienen la forma `{ "mensaje": string, "detalles"?: string[] }`.

Autenticación: `POST /api/auth/login` devuelve `{ token, usuario }`; el token se envía en cada petición como `Authorization: Bearer <token>`.

Roles: **público** (sin sesión), `cajero`, `auxiliar`, `administrador`. Un rol sin permiso recibe `403`; sin token, `401`.

## `/api/auth`

| Método | Ruta | Quién puede |
| --- | --- | --- |
| POST | `/api/auth/login` | público |
| GET | `/api/auth/perfil` | cualquier usuario con sesión |
| PUT | `/api/auth/perfil` | cualquier usuario con sesión |

## `/api/publico`

| Método | Ruta | Quién puede |
| --- | --- | --- |
| GET | `/api/publico/tienda` | público |
| GET | `/api/publico/categorias` | público |
| GET | `/api/publico/ofertas` | público |
| GET | `/api/publico/productos` | público |
| GET | `/api/publico/productos/:id` | público |

El catálogo acepta `buscar`, `categoria`, `disponibles=true` y `ofertas=true` juntos. Con `pagina=1` devuelve `productos` (hasta ocho), `total`, `pagina` y `paginas`. Si se pide una página posterior a la última, devuelve la última. Sin `pagina` entrega el arreglo completo filtrado.

## `/api/categorias`

| Método | Ruta | Quién puede |
| --- | --- | --- |
| GET | `/api/categorias` | cajero, auxiliar, administrador |
| GET | `/api/categorias/:id` | cajero, auxiliar, administrador |
| POST | `/api/categorias` | auxiliar, administrador |
| PUT | `/api/categorias/:id` | auxiliar, administrador |
| DELETE | `/api/categorias/:id` | administrador |

## `/api/proveedores`

| Método | Ruta | Quién puede |
| --- | --- | --- |
| GET | `/api/proveedores` | cajero, auxiliar, administrador |
| GET | `/api/proveedores/:id` | cajero, auxiliar, administrador |
| POST | `/api/proveedores` | auxiliar, administrador |
| PUT | `/api/proveedores/:id` | auxiliar, administrador |
| DELETE | `/api/proveedores/:id` | administrador |

## `/api/productos`

| Método | Ruta | Quién puede |
| --- | --- | --- |
| GET | `/api/productos` | cajero, auxiliar, administrador |
| GET | `/api/productos/:id` | cajero, auxiliar, administrador |
| POST | `/api/productos` | auxiliar, administrador |
| PUT | `/api/productos/:id` | auxiliar, administrador |
| DELETE | `/api/productos/:id` | administrador |

los precios de compra, venta y oferta deben ser importes no negativos con un máximo de dos decimales. las existencias se registran en unidades enteras. al editar, la existencia se cambia desde los movimientos de inventario.

## `/api/clientes`

| Método | Ruta | Quién puede |
| --- | --- | --- |
| GET | `/api/clientes` | cajero, administrador |
| GET | `/api/clientes/:id` | cajero, administrador |
| POST | `/api/clientes` | cajero, administrador |
| PUT | `/api/clientes/:id` | administrador |
| DELETE | `/api/clientes/:id` | administrador |

## `/api/usuarios`

| Método | Ruta | Quién puede |
| --- | --- | --- |
| GET | `/api/usuarios` | administrador |
| GET | `/api/usuarios/:id` | administrador |
| POST | `/api/usuarios` | administrador |
| PUT | `/api/usuarios/:id` | administrador |
| DELETE | `/api/usuarios/:id` | administrador |

## `/api/turnos`

| Método | Ruta | Quién puede |
| --- | --- | --- |
| GET | `/api/turnos/actual` | cajero, administrador |
| POST | `/api/turnos/abrir` | cajero, administrador |
| PUT | `/api/turnos/:id/cerrar` | cajero, administrador |
| GET | `/api/turnos` | cajero, administrador |
| GET | `/api/turnos/:id` | cajero, administrador |

## `/api/ventas`

| Método | Ruta | Quién puede |
| --- | --- | --- |
| GET | `/api/ventas` | cajero, administrador |
| POST | `/api/ventas` | cajero, administrador |
| GET | `/api/ventas/:id` | cajero, administrador |
| PUT | `/api/ventas/:id/cancelar` | cajero, administrador |

Para registrar una venta, envía `renglones` con `producto` y `cantidad`, el `pagoRecibido` y, si aplica, el identificador de `cliente`. La caja también envía el identificador del `turno`, un `precioEsperado` por renglón y una `claveCobro` de 32 caracteres hexadecimales en minúscula. Si el precio cambió, la API devuelve 409 y los precios vigentes antes de aplicar el cobro. Una venta nueva devuelve 201. Repetir la misma solicitud con la misma clave devuelve 200 y el ticket original. Reutilizar la clave con otro contenido devuelve 409.

## `/api/inventario`

| Método | Ruta | Quién puede |
| --- | --- | --- |
| GET | `/api/inventario/movimientos` | auxiliar, administrador |
| POST | `/api/inventario/movimientos` | auxiliar, administrador |
| GET | `/api/inventario/bajos` | auxiliar, administrador |

El historial se filtra por `producto`, `tipo`, `venta`, `desde` y `hasta`. Con `pagina=1&limite=25` devuelve `movimientos`, `pagina`, `paginas` y `total`. Sin `pagina` conserva la respuesta en forma de arreglo. Un movimiento manual requiere una cantidad entera positiva. Salidas y mermas requieren motivo.

## `/api/reportes`

| Método | Ruta | Quién puede |
| --- | --- | --- |
| GET | `/api/reportes/ventas` | administrador |
| GET | `/api/reportes/productos-mas-vendidos` | administrador |
| GET | `/api/reportes/ventas-por-categoria` | administrador |

las ventas solo se cancelan mientras su turno está abierto. los filtros por fecha de ventas, inventario y reportes reciben desde y hasta en formato aaaa-mm-dd y usan la zona horaria de la tienda, incluyendo el día final completo.
