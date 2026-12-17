// ─────────────────────────────────────────────────────────────
// core/dibujo/comandos.js
// Los comandos de dibujo (LÍNEA, POLILÍNEA, CÍRCULO) como una
// "máquina de estados": cada vez que el usuario toca un punto,
// escribe algo o pulsa Enter, llamamos a `procesar(estado, evento)`
// y nos devuelve el estado nuevo y las entidades que hay que agregar.
//
// La interfaz (React) solo traduce clics/teclas a eventos y dibuja.
// Toda la lógica vive aquí, así se puede probar sin navegador.
//
// Eventos que entiende `procesar`:
//   { tipo: 'iniciar', comando: 'linea' | 'polilinea' | 'circulo' }
//   { tipo: 'punto', punto: {x,y} }          clic / toque (ya con referencia)
//   { tipo: 'texto', texto, cursor }         lo escrito en la barra de comandos
//   { tipo: 'enter' }                        terminar
//   { tipo: 'deshacer' }                     quitar el último punto
//   { tipo: 'cancelar' }                     Esc
//
// Los comandos de EDICIÓN (borrar, desplazar, copiar, recortar,
// equidistancia, texto, cota) viven en comandosEdicion.js; `procesar`
// les pasa el evento. `ctx` = { entidades, capa, alturaTexto }.
// ─────────────────────────────────────────────────────────────
import { crearLinea, crearPolilinea, crearCirculo } from './entidades.js';
import { interpretarCoordenada } from './coordenadas.js';
import { distancia } from './geometria.js';
import {
  COMANDOS_EDICION, NOMBRES_EDICION, faseInicial, procesarEdicion, mensajeEdicion, previaEdicion,
} from './comandosEdicion.js';

export const ESTADO_INICIAL = { comando: null, puntos: [], lineasHechas: [], fase: null, seleccion: [], objetivo: null, distancia: null };

export const NOMBRES_COMANDO = { linea: 'LÍNEA', polilinea: 'POLILÍNEA', circulo: 'CÍRCULO', ...NOMBRES_EDICION };

const esEdicion = (comando) => COMANDOS_EDICION.includes(comando);

/** Texto que se muestra al usuario diciendo qué espera el comando. */
export function mensajeDe(estado) {
  const { comando, puntos } = estado;
  if (!comando) return 'Elige una herramienta';
  if (esEdicion(comando)) return mensajeEdicion(estado);
  const n = NOMBRES_COMANDO[comando];
  if (comando === 'circulo') {
    return puntos.length === 0 ? `${n}: centro` : `${n}: radio (toca un punto o escribe el valor)`;
  }
  if (puntos.length === 0) return `${n}: primer punto`;
  const cerrar = puntos.length >= (comando === 'linea' ? 3 : 2) ? ', C = cerrar' : '';
  return `${n}: siguiente punto (Enter = terminar${cerrar})`;
}

/** El último punto marcado en el comando actual (o undefined). */
export function ultimoPunto(estado) {
  return estado.puntos[estado.puntos.length - 1];
}

// Resultado estándar: estado nuevo + entidades a agregar + ids a borrar.
function res(estado, extra = {}) {
  return { estado, nuevas: [], eliminar: [], error: null, ...extra };
}

/** Termina el comando en curso, guardando lo que haya que guardar. */
function terminar(estado, cerrada = false, capa = '0') {
  const { comando, puntos } = estado;
  const nuevas = [];
  if (comando === 'polilinea' && puntos.length >= 2) {
    nuevas.push(crearPolilinea(puntos, cerrada && puntos.length >= 3, capa));
  }
  return res({ ...ESTADO_INICIAL }, { nuevas });
}

/** Agrega un punto al comando en curso. */
function agregarPunto(estado, p, capa = '0') {
  const { comando, puntos } = estado;

  if (comando === 'linea') {
    // En AutoCAD cada tramo de LÍNEA es un objeto independiente.
    if (puntos.length === 0) return res({ ...estado, puntos: [p] });
    const linea = crearLinea(ultimoPunto(estado), p, capa);
    return res(
      { ...estado, puntos: [...puntos, p], lineasHechas: [...estado.lineasHechas, linea.id] },
      { nuevas: [linea] },
    );
  }

  if (comando === 'polilinea') {
    // La polilínea se guarda completa al terminar (Enter, C o Esc).
    return res({ ...estado, puntos: [...puntos, p] });
  }

  if (comando === 'circulo') {
    if (puntos.length === 0) return res({ ...estado, puntos: [p] });
    const r = distancia(puntos[0], p);
    if (r === 0) return res(estado, { error: 'El radio no puede ser cero' });
    return res({ ...ESTADO_INICIAL }, { nuevas: [crearCirculo(puntos[0], r, capa)] });
  }

  return res(estado);
}

/** Cierra la figura (opción C). */
function cerrar(estado, capa) {
  const { comando, puntos } = estado;
  if (comando === 'linea' && puntos.length >= 3) {
    const linea = crearLinea(ultimoPunto(estado), puntos[0], capa);
    return res({ ...ESTADO_INICIAL }, { nuevas: [linea] });
  }
  if (comando === 'polilinea' && puntos.length >= 3) return terminar(estado, true, capa);
  return res(estado, { error: 'Se necesitan más puntos para cerrar' });
}

/** Quita el último punto (opción H, "desHacer", dentro del comando). */
function deshacerPunto(estado) {
  const { comando, puntos, lineasHechas } = estado;
  if (puntos.length === 0) return res(estado);
  if (comando === 'linea' && lineasHechas.length > 0) {
    const ultimaLinea = lineasHechas[lineasHechas.length - 1];
    return res(
      { ...estado, puntos: puntos.slice(0, -1), lineasHechas: lineasHechas.slice(0, -1) },
      { eliminar: [ultimaLinea] },
    );
  }
  return res({ ...estado, puntos: puntos.slice(0, -1) });
}

/** Punto de entrada: aplica un evento al estado. */
export function procesar(estado, evento, ctx = {}) {
  const capa = ctx.capa ?? '0';
  if (evento.tipo !== 'iniciar' && esEdicion(estado.comando)) {
    return procesarEdicion(estado, evento, ctx, () => res({ ...ESTADO_INICIAL }));
  }
  switch (evento.tipo) {
    case 'iniciar': {
      // Si había un comando a medias, se termina primero (y se guarda).
      const previo = estado.comando && !esEdicion(estado.comando) ? terminar(estado, false, capa) : res(estado);
      return { ...previo, estado: { ...ESTADO_INICIAL, comando: evento.comando, fase: faseInicial(evento.comando) ?? null } };
    }

    case 'punto':
      if (!estado.comando) return res(estado);
      return agregarPunto(estado, evento.punto, capa);

    case 'enter':
    case 'cancelar':
      return terminar(estado, false, capa);

    case 'deshacer':
      return deshacerPunto(estado);

    case 'texto': {
      if (!estado.comando) return res(estado, { error: 'Elige primero una herramienta' });
      const t = evento.texto.trim();
      const op = t.toUpperCase();
      if (op === '') return terminar(estado, false, capa); // Enter vacío = terminar
      if (op === 'C') return cerrar(estado, capa);
      if (op === 'H' || op === 'U') return deshacerPunto(estado);

      // En CÍRCULO, después del centro, un número solo es el radio
      // (con punto decimal: "2.5"; "2,5" se lee como coordenada Este,Norte).
      if (estado.comando === 'circulo' && estado.puntos.length === 1 && /^\d*\.?\d+$/.test(t)) {
        const r = Number(t);
        if (!(r > 0)) return res(estado, { error: 'Radio no válido' });
        return res({ ...ESTADO_INICIAL }, { nuevas: [crearCirculo(estado.puntos[0], r, capa)] });
      }

      const r = interpretarCoordenada(t, { ultimo: ultimoPunto(estado), cursor: evento.cursor });
      if (r.error) return res(estado, { error: r.error });
      return agregarPunto(estado, r.punto, capa);
    }

    default:
      return res(estado);
  }
}

/**
 * Entidades temporales para dibujar mientras se mueve el cursor
 * (la "línea elástica" de AutoCAD). No se guardan en el dibujo.
 */
export function vistaPrevia(estado, cursor, ctx = {}) {
  const { comando, puntos } = estado;
  if (esEdicion(comando)) return previaEdicion(estado, cursor, ctx);
  if (!comando || puntos.length === 0 || !cursor) return [];
  const ultimo = puntos[puntos.length - 1];
  if (comando === 'linea') return [{ id: 'previa', tipo: 'linea', a: ultimo, b: cursor }];
  if (comando === 'polilinea') {
    return [{ id: 'previa', tipo: 'polilinea', vertices: [...puntos, cursor], cerrada: false }];
  }
  if (comando === 'circulo') {
    const r = distancia(puntos[0], cursor);
    return [
      { id: 'previa-r', tipo: 'linea', a: puntos[0], b: cursor },
      ...(r > 0 ? [{ id: 'previa', tipo: 'circulo', centro: puntos[0], radio: r }] : []),
    ];
  }
  return [];
}
