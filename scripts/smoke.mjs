// Smoke test of the public API contract against a deployed Pulso.
//
// Read-only: three GET requests, no tokens or secrets. Run it with
//   node scripts/smoke.mjs
// or against another deployment with
//   BASE_URL=http://localhost:3000 node scripts/smoke.mjs
// Exits with code 1 and says which check failed if the contract is broken.

const BASE_URL = (process.env.BASE_URL ?? 'https://pulso-cyan-zeta.vercel.app').replace(/\/+$/, '');
const TIMEOUT_MS = 20_000;

const anioActual = new Date().getUTCFullYear();

const esString = (valor) => typeof valor === 'string';
const esNumero = (valor) => typeof valor === 'number' && Number.isFinite(valor);
const esObjeto = (valor) => typeof valor === 'object' && valor !== null && !Array.isArray(valor);

function esIndicador(valor) {
  return (
    esObjeto(valor) &&
    esString(valor.codigo) &&
    esString(valor.nombre) &&
    esString(valor.unidad_medida) &&
    esString(valor.fecha) &&
    esNumero(valor.valor)
  );
}

const CASOS = [
  {
    nombre: 'snapshot',
    ruta: '/api/indicadores',
    status: 200,
    validar(body) {
      if (!esObjeto(body)) return 'the body is not a JSON object';
      for (const campo of ['version', 'autor', 'fecha']) {
        if (!esString(body[campo])) return `"${campo}" is not a string`;
      }
      const indicadores = Object.entries(body).filter(
        ([clave]) => !['version', 'autor', 'fecha'].includes(clave),
      );
      if (indicadores.length === 0) return 'the snapshot has no indicators';
      const invalido = indicadores.find(([, valor]) => !esIndicador(valor));
      if (invalido) return `"${invalido[0]}" is not a valid Indicador`;
      return null;
    },
  },
  {
    nombre: 'history',
    ruta: `/api/indicadores/dolar/${anioActual - 1}`,
    status: 200,
    validar(body) {
      if (!esObjeto(body)) return 'the body is not a JSON object';
      for (const campo of ['codigo', 'nombre', 'unidad_medida']) {
        if (!esString(body[campo])) return `"${campo}" is not a string`;
      }
      if (!Array.isArray(body.serie) || body.serie.length === 0) {
        return '"serie" is not a non-empty array';
      }
      const indice = body.serie.findIndex(
        (punto) => !esObjeto(punto) || !esString(punto.fecha) || !esNumero(punto.valor),
      );
      if (indice !== -1) return `"serie[${indice}]" is not { fecha: string, valor: number }`;
      return null;
    },
  },
  {
    nombre: 'history 400',
    ruta: `/api/indicadores/bitcoin/${anioActual}`,
    status: 400,
    validar(body) {
      if (!esObjeto(body) || !esString(body.error)) return 'the body is not { error: string }';
      return null;
    },
  },
];

async function verificar(caso) {
  const url = `${BASE_URL}${caso.ruta}`;
  let response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (error) {
    return `request failed: ${error instanceof Error ? error.message : String(error)}`;
  }

  const contentType = response.headers.get('content-type') ?? '(none)';
  const recibido = `got ${response.status}, content-type ${contentType}`;

  if (response.status !== caso.status) return `expected status ${caso.status}; ${recibido}`;
  if (!contentType.startsWith('application/json')) {
    return `expected content-type application/json; ${recibido}`;
  }

  let body;
  try {
    body = await response.json();
  } catch {
    return `the body is not valid JSON; ${recibido}`;
  }

  const problema = caso.validar(body);
  return problema ? `${problema}; ${recibido}` : null;
}

console.log(`Smoke test against ${BASE_URL}`);
let fallos = 0;
for (const caso of CASOS) {
  const problema = await verificar(caso);
  if (problema) {
    fallos += 1;
    console.error(`FAIL ${caso.nombre} (GET ${caso.ruta}): ${problema}`);
  } else {
    console.log(`ok   ${caso.nombre} (GET ${caso.ruta})`);
  }
}

if (fallos > 0) {
  console.error(`${fallos} of ${CASOS.length} checks failed`);
  process.exit(1);
}
console.log(`All ${CASOS.length} checks passed`);
