// ─────────────────────────────────────────────────────────────
// core/proyecto.js
// Guardar y abrir un proyecto completo en UN archivo de texto (JSON):
// puntos del levantamiento + dibujo (entidades) + capas + opciones de
// la superficie, de las curvas, la cota de diseño y el área de corte y
// lleno (el TIN, las curvas y
// los volúmenes no se guardan: se vuelven a calcular al abrir).
//
// El archivo lleva un "formato" y una "version" para que, si en el
// futuro cambia la estructura, la app sepa leer los archivos viejos.
// ─────────────────────────────────────────────────────────────
import { capasIniciales, CAPA_0 } from './dibujo/capas.js';

export const FORMATO = 'app-topo';
export const VERSION = 1;
export const EXTENSION = '.apptopo.json';

/**
 * Convierte el proyecto en texto para guardarlo.
 * @param {{nombre, puntos, entidades, capas, capaActual, superficie, curvas, volumen}} p
 */
export function proyectoATexto({ nombre = '', puntos = [], entidades = [], capas = capasIniciales(), capaActual = CAPA_0, alturaTexto = 1, superficie = {}, curvas = {}, volumen = {}, plano = {} }) {
  return JSON.stringify({
    formato: FORMATO,
    version: VERSION,
    guardado: new Date().toISOString(),
    nombre,
    puntos,
    capas,
    capaActual,
    alturaTexto,
    entidades,
    superficie,
    curvas,
    volumen,
    plano,
  });
}

/**
 * Lee el texto de un archivo de proyecto.
 * @returns {{proyecto} | {error:string}}
 */
export function textoAProyecto(texto) {
  let datos;
  try {
    datos = JSON.parse(texto);
  } catch {
    return { error: 'El archivo no es un proyecto válido (no es JSON)' };
  }
  if (!datos || datos.formato !== FORMATO) return { error: 'El archivo no es un proyecto de App Topo' };
  if (datos.version > VERSION) return { error: 'El proyecto es de una versión más nueva de la app' };

  const puntos = Array.isArray(datos.puntos) ? datos.puntos : [];
  const entidades = Array.isArray(datos.entidades) ? datos.entidades : [];
  let capas = Array.isArray(datos.capas) && datos.capas.length > 0 ? datos.capas : capasIniciales();

  // Aseguramos que exista la capa 0 y cada capa que usen las entidades.
  if (!capas.some((c) => c.nombre === CAPA_0)) capas = [...capasIniciales(), ...capas];
  for (const e of entidades) {
    if (!e.capa) e.capa = CAPA_0;
    if (!capas.some((c) => c.nombre === e.capa)) capas = [...capas, { nombre: e.capa, color: '#ffffff', visible: true }];
  }
  const capaActual = capas.some((c) => c.nombre === datos.capaActual) ? datos.capaActual : CAPA_0;

  // Opciones de la superficie (proyectos viejos no las tienen).
  const superficie = {};
  if (datos.superficie && Number(datos.superficie.ladoMaximo) > 0) superficie.ladoMaximo = Number(datos.superficie.ladoMaximo);
  // Capas del dibujo que son líneas de quiebre del TIN.
  const capasQuiebre = datos.superficie?.capasQuiebre;
  if (Array.isArray(capasQuiebre)) superficie.capasQuiebre = capasQuiebre.filter((c) => typeof c === 'string');

  // Opciones de las curvas de nivel.
  const curvas = {};
  if (Number(datos.curvas?.intervalo) > 0) curvas.intervalo = Number(datos.curvas.intervalo);
  if (Number(datos.curvas?.cadaMayor) > 0) curvas.cadaMayor = Number(datos.curvas.cadaMayor);

  // Cota de diseño del corte y lleno.
  const volumen = {};
  if (Number.isFinite(datos.volumen?.cotaDiseno)) volumen.cotaDiseno = datos.volumen.cotaDiseno;
  // Área de cálculo (polígono en planta), si se marcó una.
  const area = datos.volumen?.area;
  if (Array.isArray(area) && area.length >= 3 && area.every((v) => Number.isFinite(v?.e) && Number.isFinite(v?.n))) {
    volumen.area = area.map((v) => ({ e: v.e, n: v.n }));
    volumen.soloArea = datos.volumen.soloArea !== false;
  }

  // Altura de textos y cotas nuevos (proyectos viejos no la tienen).
  const alturaTexto = Number(datos.alturaTexto) > 0 ? Number(datos.alturaTexto) : 1;
  // Opciones del plano para imprimir (paso Planos): se guardan tal cual.
  const plano = datos.plano && typeof datos.plano === 'object' ? datos.plano : {};

  return { proyecto: { nombre: datos.nombre ?? '', puntos, entidades, capas, capaActual, alturaTexto, superficie, curvas, volumen, plano } };
}

/** Nombre sugerido para el archivo, a partir del nombre del levantamiento. */
export function nombreArchivo(nombre) {
  const base = (nombre || 'proyecto').replace(/\.(csv|txt|json)$/i, '').replace(/\.apptopo$/i, '');
  return base + EXTENSION;
}
