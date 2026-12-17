// ─────────────────────────────────────────────────────────────
// ui/volumen/CapaArea.jsx
// Dibuja el contorno del área de cálculo (naranja) y, mientras se
// marca, las esquinas puestas, la línea elástica hasta el cursor y el
// cuadrito del imán.
// En 3D el contorno se apoya sobre el terreno (cota del TIN).
// ─────────────────────────────────────────────────────────────
import { useEffect } from 'react';
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { cotaEnTIN } from '../../core/tin.js';

const COLOR_AREA = '#ff9800';
const COLOR_IMAN = '#ffd400';
const TROZOS = 16; // en 3D cada lado se parte en pedazos para seguir el terreno

/**
 * Props:
 *   ctx       { escena, modo, aEscena } del visor
 *   area      polígono guardado [{e,n}] o null
 *   marcando  estado de useArea mientras se marca (o null)
 *   tin       superficie, para apoyar el contorno en 3D
 */
export default function CapaArea({ ctx, area, marcando, tin }) {
  useEffect(() => {
    if (!ctx) return;
    const en3D = ctx.modo === '3d';
    const cota = (e, n) => (en3D && tin ? cotaEnTIN(tin, e, n) ?? undefined : undefined);
    const grupo = new THREE.Group();

    // Convierte una lista de puntos en tramos de línea (cerrada o abierta).
    function tramos(pts, cerrada) {
      const arr = [];
      const n = cerrada ? pts.length : pts.length - 1;
      for (let i = 0; i < n; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const k = en3D ? TROZOS : 1;
        for (let j = 0; j < k; j++) {
          const p = { e: a.e + (b.e - a.e) * (j / k), n: a.n + (b.n - a.n) * (j / k) };
          const q = { e: a.e + (b.e - a.e) * ((j + 1) / k), n: a.n + (b.n - a.n) * ((j + 1) / k) };
          const vp = ctx.aEscena(p.e, p.n, cota(p.e, p.n));
          const vq = ctx.aEscena(q.e, q.n, cota(q.e, q.n));
          arr.push(vp.x, vp.y, vp.z, vq.x, vq.y, vq.z);
        }
      }
      return arr;
    }

    function lineas(arr, color, ancho, discontinua = false) {
      if (arr.length === 0) return;
      const material = new LineMaterial({ color, linewidth: ancho, depthTest: false, dashed: discontinua, dashSize: 3, gapSize: 2 });
      const obj = new LineSegments2(new LineSegmentsGeometry().setPositions(arr), material);
      if (discontinua) obj.computeLineDistances();
      obj.frustumCulled = false;
      obj.renderOrder = 15;
      grupo.add(obj);
    }

    function puntitos(pts, color, tam) {
      if (pts.length === 0) return;
      const pos = new Float32Array(pts.length * 3);
      pts.forEach((p, i) => { const v = ctx.aEscena(p.e, p.n, cota(p.e, p.n)); pos.set([v.x, v.y, v.z], i * 3); });
      const obj = new THREE.Points(
        new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)),
        new THREE.PointsMaterial({ color, size: tam, sizeAttenuation: false, depthTest: false }),
      );
      obj.frustumCulled = false;
      obj.renderOrder = 16;
      grupo.add(obj);
    }

    if (marcando?.activo) {
      const v = marcando.vertices;
      lineas(tramos(v, false), COLOR_AREA, 3);
      // Línea elástica hasta el cursor y, si ya hay 2+ esquinas, de vuelta a la primera.
      if (marcando.cursor && v.length > 0) {
        const elastica = v.length >= 2 ? [v[v.length - 1], marcando.cursor, v[0]] : [v[v.length - 1], marcando.cursor];
        lineas(tramos(elastica, false), COLOR_AREA, 1.5, true);
      }
      puntitos(v, COLOR_AREA, 9);
      if (marcando.referencia && marcando.cursor) puntitos([marcando.cursor], COLOR_IMAN, 14);
    } else if (area) {
      lineas(tramos(area, true), COLOR_AREA, 3);
    }

    ctx.escena.add(grupo);
    return () => {
      ctx.escena.remove(grupo);
      grupo.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    };
  }, [ctx, area, marcando?.activo, marcando?.vertices, marcando?.cursor, marcando?.referencia, tin]);

  return null;
}
