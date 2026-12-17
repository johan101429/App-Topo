// ─────────────────────────────────────────────────────────────
// ui/volumen/useArea.js
// "Hook" para marcar en el plano el área donde se calcula el corte y
// lleno: cada toque agrega una esquina; tocar de nuevo la primera
// esquina (o el botón "Cerrar área") termina el polígono.
// Las esquinas se "imantan" a los puntos topográficos y a los vértices
// del dibujo, igual que en el paso Dibujo.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react';
import { buscarReferencia } from '../../core/dibujo/referencias.js';
import { problemaDeArea } from '../../core/area.js';

// Radio de imán en píxeles (el dedo es menos preciso que el ratón).
const IMAN_PX = { mouse: 12, touch: 28, pen: 16 };
// Referencias que tienen sentido para marcar un área.
const REFERENCIAS = ['punto', 'extremo', 'medio', 'centro', 'interseccion'];

/**
 * @param {Array} puntos     puntos topográficos
 * @param {Array} entidades  objetos del dibujo
 * @param {(area) => void} alTerminar  recibe el área cerrada [{e,n}, ...]
 */
export function useArea(puntos, entidades, alTerminar) {
  const [activo, setActivo] = useState(false);
  const [vertices, setVertices] = useState([]); // [{e,n}] ya marcados
  const [cursor, setCursor] = useState(null); // {e,n} bajo el puntero (imantado)
  const [referencia, setReferencia] = useState(null);
  const [error, setError] = useState(null);

  // Posición final del toque: la del imán si hay uno cerca.
  function resolver(e, n, info) {
    const tolerancia = (IMAN_PX[info?.tipoPuntero] ?? 16) * (info?.metrosPorPixel || 0);
    const ref = tolerancia > 0
      ? buscarReferencia({ x: e, y: n }, { entidades, puntosTopo: puntos, tolerancia, activas: REFERENCIAS })
      : null;
    return { punto: ref ? { e: ref.punto.x, n: ref.punto.y } : { e, n }, ref, tolerancia };
  }

  function cerrar(lista = vertices) {
    const problema = problemaDeArea(lista);
    if (problema) { setError(problema); return; }
    alTerminar(lista);
    salir();
  }

  function salir() {
    setActivo(false);
    setVertices([]);
    setCursor(null);
    setReferencia(null);
    setError(null);
  }

  function alTocarPlano(e, n, info) {
    if (!activo) return;
    const { punto, ref, tolerancia } = resolver(e, n, info);
    setError(null);
    // Tocar cerca de la primera esquina cierra el área.
    const primera = vertices[0];
    if (vertices.length >= 3 && Math.hypot(punto.e - primera.e, punto.n - primera.n) <= Math.max(tolerancia, 1e-9)) {
      cerrar();
      return;
    }
    setVertices([...vertices, punto]);
    setCursor(punto);
    setReferencia(ref);
  }

  function alMoverPuntero(e, n, info) {
    if (!activo) return;
    const { punto, ref } = resolver(e, n, info);
    setCursor(punto);
    setReferencia(ref);
  }

  return {
    activo,
    vertices,
    cursor,
    referencia,
    error,
    iniciar: () => { salir(); setActivo(true); },
    deshacerPunto: () => { setVertices(vertices.slice(0, -1)); setError(null); },
    cerrar: () => cerrar(),
    cancelar: salir,
    alTocarPlano,
    alMoverPuntero,
  };
}
