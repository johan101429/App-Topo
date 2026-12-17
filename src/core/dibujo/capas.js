// ─────────────────────────────────────────────────────────────
// core/dibujo/capas.js
// Capas (layers), como en AutoCAD: cada entidad pertenece a una capa
// por su nombre (entidad.capa). La capa define el color y si se ve.
//
//   capa = { nombre: 'VIA', color: '#ff0000', visible: true }
//
// La capa "0" existe siempre y no se puede borrar ni renombrar.
// Todas las funciones son "puras": reciben la lista y devuelven una
// lista NUEVA, sin modificar la original (así React detecta el cambio
// y es fácil deshacer).
// ─────────────────────────────────────────────────────────────

export const CAPA_0 = '0';

// Colores sugeridos para capas nuevas (parecidos a los básicos de AutoCAD).
export const COLORES = ['#ffffff', '#ff4d4d', '#ffd400', '#4cd964', '#4fc3f7', '#5b7cff', '#ff66ff', '#ff9f40', '#b0b0b0'];

export function capasIniciales() {
  return [{ nombre: CAPA_0, color: '#ffffff', visible: true }];
}

/** Limpia un nombre: sin espacios a los lados y en MAYÚSCULAS (costumbre de AutoCAD). */
function normalizar(nombre) {
  return String(nombre ?? '').trim().toUpperCase();
}

/** Revisa si un nombre es válido y no está repetido. Devuelve un mensaje de error o null. */
export function validarNombre(capas, nombre, nombreActual) {
  const n = normalizar(nombre);
  if (n === '') return 'Escribe un nombre para la capa';
  if (/[<>/\\":;?*|=`]/.test(n)) return 'El nombre no puede tener < > / \\ " : ; ? * | = `';
  if (n !== normalizar(nombreActual) && capas.some((c) => c.nombre === n)) return `Ya existe la capa ${n}`;
  return null;
}

/** Agrega una capa. Si no se da color, toma el siguiente de la lista. */
export function crearCapa(capas, nombre, color) {
  const error = validarNombre(capas, nombre);
  if (error) return { capas, error };
  const c = color ?? COLORES[capas.length % COLORES.length];
  return { capas: [...capas, { nombre: normalizar(nombre), color: c, visible: true }], error: null };
}

/** Cambia una propiedad (color o visible) de una capa. */
export function cambiarCapa(capas, nombre, cambios) {
  return capas.map((c) => (c.nombre === nombre ? { ...c, ...cambios } : c));
}

/** Prende (visible = true) o apaga todas las capas de una vez. */
export function verTodas(capas, visible) {
  return capas.map((c) => (c.visible === visible ? c : { ...c, visible }));
}

/**
 * Renombra una capa y también las entidades que la usan.
 * Devuelve { capas, entidades, error }.
 */
export function renombrarCapa(capas, entidades, viejo, nuevo) {
  if (viejo === CAPA_0) return { capas, entidades, error: 'La capa 0 no se puede renombrar' };
  const error = validarNombre(capas, nuevo, viejo);
  if (error) return { capas, entidades, error };
  const n = normalizar(nuevo);
  return {
    capas: capas.map((c) => (c.nombre === viejo ? { ...c, nombre: n } : c)),
    entidades: entidades.map((e) => (e.capa === viejo ? { ...e, capa: n } : e)),
    error: null,
  };
}

/** Borra una capa solo si no es la 0 y está vacía (como PURGE de AutoCAD). */
export function eliminarCapa(capas, entidades, nombre) {
  if (nombre === CAPA_0) return { capas, error: 'La capa 0 no se puede borrar' };
  const usadas = entidades.filter((e) => e.capa === nombre).length;
  if (usadas > 0) return { capas, error: `La capa ${nombre} tiene ${usadas} objeto(s); bórralos o muévelos primero` };
  return { capas: capas.filter((c) => c.nombre !== nombre), error: null };
}

/** Entidades que se ven (su capa existe y está visible). */
export function entidadesVisibles(entidades, capas) {
  const visibles = new Set(capas.filter((c) => c.visible).map((c) => c.nombre));
  return entidades.filter((e) => visibles.has(e.capa ?? CAPA_0));
}

/** Color de una entidad según su capa. */
export function colorDe(entidad, capas) {
  return capas.find((c) => c.nombre === (entidad.capa ?? CAPA_0))?.color ?? '#ffffff';
}
