// ─────────────────────────────────────────────────────────────
// ui/volumen/CapaVolumen.jsx
// Pinta sobre el terreno las zonas de CORTE (rojo) y de LLENO (verde)
// y, en 3D, el plano de la cota de diseño (azul transparente).
// ─────────────────────────────────────────────────────────────
import { useEffect } from 'react';
import * as THREE from 'three';

const COLOR = { corte: new THREE.Color('#e53935'), lleno: new THREE.Color('#43a047') };

/**
 * Props:
 *   ctx         { escena, modo, aEscena } que entrega el visor
 *   piezas      resultado de piezasCorteLleno (core/volumen.js), o null
 *   cotaDiseno  cota del plano de diseño (para dibujarlo)
 *   plano       mostrar el plano de diseño (solo en 3D)
 *   limites     límites de los puntos (para el tamaño del plano)
 */
export default function CapaVolumen({ ctx, piezas, cotaDiseno, plano, limites }) {
  useEffect(() => {
    if (!ctx || !piezas || piezas.length === 0) return;
    const { escena, aEscena } = ctx;
    const grupo = new THREE.Group();

    // 1) Zonas de corte y lleno: cada pieza es un triángulo con su color.
    const posiciones = new Float32Array(piezas.length * 9);
    const colores = new Float32Array(piezas.length * 9);
    piezas.forEach((p, i) => {
      const color = COLOR[p.tipo];
      [p.a, p.b, p.c].forEach((v, j) => {
        const s = aEscena(v.e, v.n, v.z);
        posiciones.set([s.x, s.y, s.z], i * 9 + j * 3);
        colores.set([color.r, color.g, color.b], i * 9 + j * 3);
      });
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(posiciones, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colores, 3));
    grupo.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false,
      // Un poquito "hacia adelante" para que se vea encima de la superficie.
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    })));

    // 2) Plano de diseño (en 2D no se dibuja: desde arriba taparía todo).
    if (plano && ctx.modo === '3d' && limites) {
      const ancho = (limites.max.e - limites.min.e) * 1.1 || 1;
      const largo = (limites.max.n - limites.min.n) * 1.1 || 1;
      const malla = new THREE.Mesh(
        new THREE.PlaneGeometry(ancho, largo),
        new THREE.MeshBasicMaterial({ color: '#4fc3f7', transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }),
      );
      malla.rotation.x = -Math.PI / 2; // PlaneGeometry nace vertical; lo acostamos
      malla.position.copy(aEscena(limites.centro.e, limites.centro.n, cotaDiseno));
      const borde = new THREE.LineSegments(
        new THREE.EdgesGeometry(malla.geometry),
        new THREE.LineBasicMaterial({ color: '#4fc3f7' }),
      );
      borde.rotation.copy(malla.rotation);
      borde.position.copy(malla.position);
      grupo.add(malla, borde);
    }

    escena.add(grupo);
    return () => {
      escena.remove(grupo);
      grupo.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    };
  }, [ctx, piezas, cotaDiseno, plano, limites]);

  return null;
}
