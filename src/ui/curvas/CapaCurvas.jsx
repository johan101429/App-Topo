// ─────────────────────────────────────────────────────────────
// ui/curvas/CapaCurvas.jsx
// Dibuja las curvas de nivel en la escena del visor:
//  - menores: líneas finas;
//  - mayores: líneas más gruesas y con su cota rotulada.
// Las curvas van a su propia cota, así en 3D quedan sobre el terreno.
// ─────────────────────────────────────────────────────────────
import { useEffect } from 'react';
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

const MAX_ROTULOS = 80; // más rótulos tapan el plano (sobre todo en celular)

/**
 * Props:
 *   ctx              { escena, aEscena } que entrega el visor
 *   curvas           resultado de curvasDeNivel (core/curvas.js)
 *   rotulos          mostrar la cota de las curvas mayores
 *   sobreSuperficie  true si la superficie de colores está visible
 *                    (cambia el color de las líneas para que se vean)
 *   tamano           tamaño del terreno en metros (para espaciar rótulos)
 */
export default function CapaCurvas({ ctx, curvas, rotulos, sobreSuperficie, tamano }) {
  useEffect(() => {
    if (!ctx || !curvas || curvas.length === 0) return;
    const { escena, aEscena } = ctx;
    const grupo = new THREE.Group();

    // Colores: café oscuro sobre la superficie, café claro sobre el fondo oscuro.
    const colorMenor = sobreSuperficie ? '#6d4c41' : '#b8977a';
    const colorMayor = sobreSuperficie ? '#3e2723' : '#ffd59a';

    // 1) Pasamos cada segmento [e1,n1,e2,n2] a coordenadas de escena (x,y,z).
    const menores = [];
    const mayores = [];
    for (const curva of curvas) {
      const destino = curva.mayor ? mayores : menores;
      const s = curva.segmentos;
      for (let i = 0; i < s.length; i += 4) {
        const a = aEscena(s[i], s[i + 1], curva.cota);
        const b = aEscena(s[i + 2], s[i + 3], curva.cota);
        destino.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    }

    // 2) Menores: líneas de 1 píxel (lo más liviano para el celular).
    if (menores.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(menores, 3));
      grupo.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: colorMenor })));
    }
    // 3) Mayores: líneas gruesas (LineSegments2 permite grosor en píxeles).
    if (mayores.length) {
      const linea = new LineSegments2(
        new LineSegmentsGeometry().setPositions(mayores),
        new LineMaterial({ color: colorMayor, linewidth: 2.5 }),
      );
      grupo.add(linea);
    }

    // 4) Rótulos de las mayores: un rótulo en el centro de un segmento, y
    //    otro solo si queda lejos (una cuarta parte del terreno) de los ya puestos.
    if (rotulos) {
      const espacio2 = (tamano / 4) ** 2;
      const puestos = [];
      for (const curva of curvas) {
        if (!curva.mayor) continue;
        const s = curva.segmentos;
        for (let i = 0; i < s.length && puestos.length < MAX_ROTULOS; i += 4) {
          const e = (s[i] + s[i + 2]) / 2;
          const n = (s[i + 1] + s[i + 3]) / 2;
          if (puestos.some((p) => p.cota === curva.cota && (p.e - e) ** 2 + (p.n - n) ** 2 < espacio2)) continue;
          puestos.push({ e, n, cota: curva.cota });
          const div = document.createElement('div');
          div.className = 'etiqueta-curva';
          // Sin separador de miles: "2600" y no "2.600", que se confunde con decimales.
          div.textContent = curva.cota.toLocaleString('es-CO', { maximumFractionDigits: 2, useGrouping: false });
          const rotulo = new CSS2DObject(div);
          rotulo.position.copy(aEscena(e, n, curva.cota));
          grupo.add(rotulo);
        }
      }
    }

    escena.add(grupo);
    return () => {
      // Quitar cada rótulo de su grupo hace que Three borre su <div> de la página.
      grupo.children.filter((o) => o.isCSS2DObject).forEach((o) => grupo.remove(o));
      escena.remove(grupo);
      grupo.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    };
  }, [ctx, curvas, rotulos, sobreSuperficie, tamano]);

  return null;
}
