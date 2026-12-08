# Correspondencia con la propuesta

La tienda cubre la operación de mostrador de una sucursal. La [propuesta original](propuesta/Propuesta_Proyecto_DelgadoFloresRobertoFrancisco_2026_2027_I.pdf) incluye el modelo de datos y los bocetos del catálogo, punto de venta, gestión de productos y corte de caja.

| Quién usa el sistema | Qué puede hacer |
| --- | --- |
| Visitante | Consultar dirección, teléfono, horarios y ofertas. Buscar por nombre, combinar filtros de categoría, disponibilidad y oferta, y abrir la ficha con imagen y precio. |
| Cajero | Consultar el catálogo interno y sus existencias, registrar clientes, abrir su turno, cobrar, revisar el ticket, cancelar ventas de su turno abierto y hacer el corte. |
| Auxiliar | Crear y editar productos, categorías y proveedores. Registrar entradas, salidas y mermas, consultar el historial y detectar existencias bajas. |
| Administrador | Operar la caja y el inventario, administrar productos y ofertas, categorías, proveedores, clientes y usuarios. Revisar cortes de todos los cajeros y reportes de ventas por periodo, producto y categoría. |
| Personal autenticado | Actualizar su perfil y cambiar su contraseña desde **Mi cuenta**. |

## Especificaciones técnicas

La siguiente tabla corresponde a las [especificaciones generales del curso](propuesta/Especificaciones_Proyecto_Aplicaciones_Web_Escalables.pdf).

| Requisito del curso | Implementación |
| --- | --- |
| Interfaz Angular responsiva | Componentes de Angular y formularios reactivos en `frontend/src/app`. Los componentes manejan la interacción y Bootstrap CSS aporta estilos de base. |
| Servicios Angular para la API REST | Los servicios en `frontend/src/app/services` usan HttpClient para consultar y actualizar cada entidad. |
| Node.js y Express | Las rutas delegan a controladores en `backend/src/controllers`. Los middlewares se encargan de autenticación, autorización por rol, identificadores y respuestas de error. |
| Autenticación y autorización JWT | Al iniciar sesión se emite un token. El servidor valida la cuenta activa y su rol actual. Al navegar por el área privada, Angular actualiza el perfil antes de mostrar sus opciones. |
| Persistencia en MongoDB | Ocho modelos Mongoose representan usuario, categoría, proveedor, producto, cliente, turno, venta y movimiento de inventario. |
| CRUD completo en cinco entidades | Usuarios, categorías, proveedores, productos y clientes disponen de alta, consulta, edición y eliminación según los permisos y las referencias históricas. |
| Manejo de errores | La API devuelve mensajes y códigos HTTP. Los formularios señalan campos inválidos. El catálogo permite reintentar consultas y la caja permite recuperar un cobro cuya respuesta se perdió. |

## Reglas que se pueden comprobar

- Una venta y su cancelación actualizan ticket, inventario y turno en una transacción. Un reintento del mismo cobro recupera el folio original.
- El servidor calcula el importe desde el precio u oferta vigentes. Si un artículo cambia de precio mientras está en el ticket, el cajero revisa el nuevo total antes de cobrar.
- El efectivo esperado suma el fondo inicial y las ventas vigentes. El corte conserva el efectivo contado y la diferencia. Los reportes excluyen las ventas canceladas.
- El inventario registra quién hizo cada movimiento y las existencias anterior y nueva. El producto con historial de ventas se retira del catálogo mediante baja lógica.
- Las fechas de los filtros y las agrupaciones de ventas usan la zona horaria de la tienda. Los importes se expresan en pesos mexicanos.

La [guía de arranque y pruebas](../README.md) incluye un recorrido de demostración y las cuentas por rol.
