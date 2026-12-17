// ─────────────────────────────────────────────────────────────
// ui/superficie/CapaSuperficie.jsx
// Dibuja la superficie TIN en la escena del visor: los triángulos
// rellenos con un color según la cota y, encima, sus bordes (la malla).
//
// Igual que CapaDibujo, no pinta nada en React (devuelve null): agrega
// objetos a la escena que presta VisorPuntos mediante `alCrearEscena`.
// ─────────────────────────────────────────────────────────────
import { useEffect } from 'react';
import * as THREE from 'three';

// Colores del terreno según la cota: de bajo (verde) a alto (café claro).
const RAMPA = ['#2e7d32', '#8bc34a', '#e6d36a', '#c58a4a', '#f1e3cf'];

/** Color de la rampa para t entre 0 (cota mínima) y 1 (cota máxima). */
function colorRampa(t, destino) {
  const x = Math.min(Math.max(t, 0), 1) * (RAMPA.length - 1);
  const i = Math.min(Math.floor(x), RAMPA.length - 2);
  return destino.set(RAMPA[i]).lerp(new THREE.Color(RAMPA[i + 1]), x - i);
}

/**
 * Props:
 *   ctx      { escena, aEscena } que entrega el visor
 *   tin      superficie de core/tin.js (o null)
 *   visible  mostrar u ocultar la superficie
 *   malla    mostrar los bordes de los triángulos
 */
export default function CapaSuperficie({ ctx, tin, visible, malla }) {
  useEffect(() => {
    if (!ctx || !tin || !visible || tin.triangulos.length === 0) return;
    const { escena, aEscena } = ctx;
    const grupo = new THREE.Group();

    // 1) Posiciones de los vértices en coordenadas de escena y color por cota.
    const { puntos, triangulos } = tin;
    let zMin = Infinity, zMax = -Infinity;
    for (const p of puntos) { if (p.z < zMin) zMin = p.z; if (p.z > zMax) zMax = p.z; }
    const posiciones = new Float32Array(puntos.length * 3);
    const colores = new Float32Array(puntos.length * 3);
    const color = new THREE.Color();
    puntos.forEach((p, i) => {
      const v = aEscena(p.e, p.n, p.z);
      posiciones.set([v.x, v.y, v.z], i * 3);
      colorRampa((p.z - zMin) / (zMax - zMin || 1), color);
      colores.set([color.r, color.g, color.b], i * 3);
    });

    // 2) Los triángulos: el arreglo de delaunator sirve DIRECTO como índice.
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(posiciones, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colores, 3));
    geo.setIndex(new THREE.BufferAttribute(triangulos, 1));
    geo.computeVertexNormals(); // para que la luz marque las pendientes
    const relleno = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.DoubleSide, // delaunator no garantiza hacia dónde "mira" cada triángulo
      // Empujamos la superficie un poquito "hacia atrás" para que los puntos
      // y las líneas que están justo encima no queden medio tapados.
      polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    }));
    grupo.add(relleno);

    // 3) Luz: una suave por todos lados y una "de sol" que da el relieve.
    grupo.add(new THREE.HemisphereLight('#ffffff', '#555555', 2.2));
    const sol = new THREE.DirectionalLight('#ffffff', 1.4);
    sol.position.set(-1, 2, 1); // desde el noroeste y arriba, como en los mapas de sombras
    grupo.add(sol);

    // 4) La malla: cada borde una sola vez (dos triángulos vecinos comparten borde).
    if (malla) {
      const vistos = new Set();
      const bordes = [];
      for (let t = 0; t < triangulos.length; t += 3) {
        for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
          const i = triangulos[t + a], j = triangulos[t + b];
          const clave = i < j ? i * 1e7 + j : j * 1e7 + i;
          if (vistos.has(clave)) continue;
          vistos.add(clave);
          bordes.push(i, j);
        }
      }
      const geoBordes = new THREE.BufferGeometry();
      geoBordes.setAttribute('position', new THREE.BufferAttribute(posiciones, 3));
      geoBordes.setIndex(bordes);
      grupo.add(new THREE.LineSegments(geoBordes, new THREE.LineBasicMaterial({
        color: '#1b1f24', transparent: true, opacity: 0.35,
      })));
    }

    escena.add(grupo);
    return () => {
      escena.remove(grupo);
      grupo.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    };
  }, [ctx, tin, visible, malla]);

  return null;
}
