abarrotes la esquina

proyecto de roberto francisco delgado flores para aplicaciones web escalables.

la tienda tiene catálogo público, ofertas, usuarios, productos, categorías, proveedores, clientes, inventario, ventas, turnos y reportes. cada empleado entra a las opciones de su rol.

para abrirlo en mac o windows necesitas node.js 24 y docker desktop. descarga el zip desde code, descomprímelo y abre esa carpeta en visual studio code. abre docker y espera a que esté listo. en windows usa la terminal símbolo del sistema. dentro de la carpeta donde está este readme, ejecuta cada línea por separado:

docker compose up -d --wait

npm run preparar

npm run datos

npm start

abre http://127.0.0.1:3000 y deja la terminal abierta. la primera preparación necesita internet. los datos de ejemplo solo se cargan si la base está vacía; repetir el comando conserva lo que ya guardaste.

puedes entrar con estas cuentas de ejemplo. respeta las mayúsculas de las contraseñas:

administrador: admin@laesquina.com / Admin1234

cajero: cajero@laesquina.com / Cajero1234

auxiliar: auxiliar@laesquina.com / Auxiliar1234

para probar una venta, entra como cajero, abre turno con un fondo de caja, agrega un producto y cobra. revisa el ticket y después cierra el turno. el administrador puede consultar el reporte y el corte.

para volver a abrirlo, inicia docker, ejecuta docker compose up -d --wait y luego npm start. para detenerlo usa ctrl+c y docker compose down. los datos permanecen guardados.

npm test ejecuta las pruebas de componentes y validaciones. npm run prueba revisa la api con una base separada llamada abarrotes_pruebas, que se vacía al terminar.

para verificar toda la entrega en tu computadora, abre docker desktop y ejecuta:

npm run verificar

ese comando prepara el proyecto, compila, ejecuta las pruebas de componentes y api, comprueba operaciones simultáneas y recorre el navegador como público, cajero, administrador y auxiliar. la primera vez necesita internet para instalar las dependencias y chromium. termina con el mensaje "verificación completa" si todo pasa. usa únicamente abarrotes_pruebas y conserva los datos de la tienda.

si se aloja en un servidor o contenedor, host se puede configurar con la variable HOST, por ejemplo HOST=0.0.0.0. también se configuran PORT, MONGODB_URI y JWT_SECRET según el servidor. el arranque local usa 127.0.0.1.
