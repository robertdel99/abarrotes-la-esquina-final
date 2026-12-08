const { spawnSync } = require('node:child_process');
const { join } = require('node:path');

const raiz = join(__dirname, '..');
const npm = process.env.npm_execpath;

if (Number(process.versions.node.split('.')[0]) !== 24 || !npm) {
  console.error('Usa Node.js 24 y ejecuta npm run verificar desde la carpeta de la tienda.');
  process.exit(1);
}

function ejecutar(comando, args, mensaje) {
  const resultado = spawnSync(comando, args, {
    cwd: raiz,
    stdio: 'inherit',
    env: { ...process.env, NG_CLI_ANALYTICS: 'false' },
  });
  if (resultado.error || resultado.status !== 0) {
    console.error(mensaje);
    process.exit(resultado.status || 1);
  }
}

if (!process.argv.includes('--mongo-iniciado')) {
  ejecutar('docker', ['info', '--format', '{{.ServerVersion}}'],
    'Abre Docker Desktop o usa npm run verificar -- --mongo-iniciado si ya tienes un replica set en ejecución.');
  ejecutar('docker', ['compose', 'up', '-d', '--wait'],
    'No se pudo iniciar MongoDB. Revisa el mensaje de Docker.');
}

for (const tarea of ['preparar', 'test', 'prueba']) {
  ejecutar(process.execPath, [npm, 'run', tarea], `Falló la etapa ${tarea}. Revisa el mensaje anterior.`);
}

ejecutar(process.execPath,
  [npm, 'install', '--prefix', '.local/pruebas', '--no-save', '--no-package-lock', 'playwright@1.58.2'],
  'No se pudo instalar la herramienta de prueba del navegador. Revisa la conexión a internet.');
ejecutar(process.execPath, ['.local/pruebas/node_modules/playwright/cli.js', 'install', 'chromium'],
  'No se pudo preparar Chromium. Revisa el mensaje anterior.');
ejecutar(process.execPath, ['backend/scripts/probar-integracion.js', '--navegador'],
  'Falló la prueba de navegador. Revisa el mensaje anterior y las capturas en .local/evidencias.');

console.log('Verificación completa: instalación, compilación, componentes, API, concurrencia y navegador correctos.');
console.log('Las pruebas usaron únicamente la base abarrotes_pruebas.');
console.log('Para abrir la tienda, ejecuta npm run datos y después npm start.');
