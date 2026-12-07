const { existsSync, readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { randomBytes } = require("node:crypto");
const { spawnSync } = require("node:child_process");

const raiz = join(__dirname, "..");
const version = Number(process.versions.node.split(".")[0]);
if (version !== 24) {
  console.error("Usa Node.js 24 para preparar el proyecto.");
  process.exit(1);
}

const archivo = join(raiz, "backend", ".env");
if (!existsSync(archivo)) {
  const ejemplo = readFileSync(join(raiz, "backend", ".env.example"), "utf8");
  writeFileSync(
    archivo,
    ejemplo.replace(
      "cambia-esta-clave-por-una-larga-y-secreta",
      randomBytes(48).toString("hex"),
    ),
    { mode: 0o600, flag: "wx" },
  );
}

for (const args of [
  ["--prefix", "backend", "ci"],
  ["--prefix", "frontend", "ci"],
  ["--prefix", "frontend", "run", "build"],
]) {
  const resultado = spawnSync(
    process.execPath,
    [process.env.npm_execpath, ...args],
    {
      cwd: raiz,
      stdio: "inherit",
      env: { ...process.env, NG_CLI_ANALYTICS: "false" },
    },
  );
  if (resultado.error || resultado.status !== 0) {
    console.error(
      "No se pudo preparar el proyecto. Revisa el mensaje anterior.",
    );
    process.exit(resultado.status || 1);
  }
}
console.log("Proyecto preparado. Ejecuta npm run datos y después npm start.");
