// ─────────────────────────────────────────────────────────────
// core/dibujo/referencias.js
// Referencias a objetos (los "OSNAP" de AutoCAD): cuando el cursor
// pasa cerca de un punto notable, el punto se "imanta" a él.
//
// Tipos que manejamos:
//   punto         un punto topográfico del levantamiento (nodo)
//   extremo       final de línea o vértice de polilínea
//   medio         punto medio de un tramo
//   centro        centro de un círculo
//   cuadrante     0°, 90°, 180° y 270° de un círculo
//   interseccion  cruce de dos tramos rectos
//   perpendicular pie de la perpendicular desde el último punto
//
// `tolerancia` está en metros reales. La interfaz la calcula a partir
// de unos píxeles en pantalla (así funciona igual con cualquier zoom).
// ─────────────────────────────────────────────────────────────
import { distancia, interseccionSegmentos, piePerpendicular, distanciaASegmento } from './geometria.js';
import { segmentosDe, extremosDe, mediosDe } from './entidades.js';

export const TIPOS_REFERENCIA = ['punto', 'extremo', 'medio', 'centro', 'cuadrante', 'interseccion', 'perpendicular'];

export const NOMBRES_REFERENCIA = {
  punto: 'Punto topográfico',
  extremo: 'Extremo',
  medio: 'Punto medio',
  centro: 'Centro',
  cuadrante: 'Cuadrante',
  interseccion: 'Intersección',
  perpendicular: 'Perpendicular',
};

// Si dos candidatos están casi igual de cerca, gana el de menor número.
const PRIORIDAD = { punto: 0, extremo: 0, interseccion: 1, centro: 2, cuadrante: 2, medio: 3, perpendicular: 4 };

/**
 * Busca la mejor referencia cerca del cursor.
 *
 * @param {{x,y}} cursor  posición del puntero en coordenadas reales
 * @param {object} opciones
 *   entidades:   entidades dibujadas
 *   puntosTopo:  puntos del levantamiento ({p,n,e,z,d}); se usan como x=e, y=n
 *   tolerancia:  radio de búsqueda en metros
 *   activas:     Set o arreglo con los tipos activados (por defecto, todos)
 *   ultimo:      último punto marcado (para perpendicular)
 * @returns {null | {tipo, punto:{x,y}, info?}}
 */
export function buscarReferencia(cursor, { entidades = [], puntosTopo = [], tolerancia, activas = TIPOS_REFERENCIA, ultimo } = {}) {
  const on = new Set(activas);
  let mejor = null;
  let mejorPuntaje = Infinity;

  // Anota un candidato si está dentro de la tolerancia y es el mejor hasta ahora.
  function candidato(tipo, punto, info) {
    const d = distancia(cursor, punto);
    if (d > tolerancia) return;
    const puntaje = d + PRIORIDAD[tipo] * tolerancia * 0.05;
    if (puntaje < mejorPuntaje) {
      mejorPuntaje = puntaje;
      // Si el punto trae cota (z), la conservamos: así el dibujo sabe su altura.
      const p = { x: punto.x, y: punto.y };
      if (typeof punto.z === 'number') p.z = punto.z;
      mejor = { tipo, punto: p, info };
    }
  }

  if (on.has('punto')) {
    for (const pt of puntosTopo) candidato('punto', { x: pt.e, y: pt.n, z: pt.z }, pt);
  }

  // Tramos rectos cercanos al cursor (para intersección y perpendicular).
  const tramosCerca = [];

  for (const ent of entidades) {
    if (on.has('extremo')) for (const p of extremosDe(ent)) candidato('extremo', p);
    if (on.has('medio')) for (const p of mediosDe(ent)) candidato('medio', p);

    if (ent.tipo === 'circulo') {
      const { centro: c, radio: r } = ent;
      // El centro se ofrece si el cursor está cerca del centro o del borde.
      const cercaDelBorde = Math.abs(distancia(cursor, c) - r) <= tolerancia;
      if (on.has('centro') && cercaDelBorde) {
        const d = distancia(cursor, c);
        if (d > tolerancia) {
          // Está en el borde: lo anotamos con un puntaje "como si" estuviera cerca.
          const puntaje = tolerancia * 0.5 + PRIORIDAD.centro * tolerancia * 0.05;
          if (puntaje < mejorPuntaje) { mejorPuntaje = puntaje; mejor = { tipo: 'centro', punto: { ...c } }; }
        }
      }
      if (on.has('centro')) candidato('centro', c);
      if (on.has('cuadrante')) {
        candidato('cuadrante', { x: c.x + r, y: c.y });
        candidato('cuadrante', { x: c.x, y: c.y + r });
        candidato('cuadrante', { x: c.x - r, y: c.y });
        candidato('cuadrante', { x: c.x, y: c.y - r });
      }
    }

    if (ent.tipo === 'arco' && on.has('centro')) candidato('centro', ent.centro);

    for (const [a, b] of segmentosDe(ent)) {
      if (distanciaASegmento(cursor, a, b) <= tolerancia) tramosCerca.push([a, b]);
    }
  }

  if (on.has('interseccion')) {
    for (let i = 0; i < tramosCerca.length; i++) {
      for (let j = i + 1; j < tramosCerca.length; j++) {
        const [a, b] = tramosCerca[i];
        const [c, d] = tramosCerca[j];
        const p = interseccionSegmentos(a, b, c, d);
        if (p) candidato('interseccion', p);
      }
    }
  }

  if (on.has('perpendicular') && ultimo) {
    for (const [a, b] of tramosCerca) {
      const pie = piePerpendicular(ultimo, a, b);
      if (pie && distancia(pie, ultimo) > 1e-9) candidato('perpendicular', pie);
    }
  }

  return mejor;
}
