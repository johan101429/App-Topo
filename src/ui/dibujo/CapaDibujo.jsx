// ─────────────────────────────────────────────────────────────
// ui/dibujo/CapaDibujo.jsx
// Dibuja en la escena de Three.js las entidades (líneas, polilíneas,
// círculos), la "línea elástica" del comando en curso y el marcador
// de la referencia a objetos (el cuadrito amarillo).
//
// No pinta nada en React (devuelve null): solo agrega objetos a la
// escena que le presta VisorPuntos mediante `alCrearEscena`.
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { segmentosDe } from '../../core/dibujo/entidades.js';

const COLOR_DIBUJO = '#ffffff';
const COLOR_PREVIA = '#4fc3f7';
const COLOR_IMAN = '#ffd400';
const SEGMENTOS_CIRCULO = 96;

/**
 * Convierte entidades en una lista plana de coordenadas de escena
 * [x1,y1,z1, x2,y2,z2, ...] donde cada par de puntos es un tramo.
 */
function aTramos(entidades, aEscena, cota) {
  const arr = [];
  const empujar = (a, b) => {
    const va = aEscena(a.x, a.y, cota);
    const vb = aEscena(b.x, b.y, cota);
    arr.push(va.x, va.y, va.z, vb.x, vb.y, vb.z);
  };
  for (const ent of entidades) {
    if (ent.tipo === 'circulo') {
      // Un círculo se dibuja como un polígono de muchos lados.
      const { centro: c, radio: r } = ent;
      for (let i = 0; i < SEGMENTOS_CIRCULO; i++) {
        const a1 = (i / SEGMENTOS_CIRCULO) * Math.PI * 2;
        const a2 = ((i + 1) / SEGMENTOS_CIRCULO) * Math.PI * 2;
        empujar(
          { x: c.x + r * Math.cos(a1), y: c.y + r * Math.sin(a1) },
          { x: c.x + r * Math.cos(a2), y: c.y + r * Math.sin(a2) },
        );
      }
    } else {
      for (const [a, b] of segmentosDe(ent)) empujar(a, b);
    }
  }
  return arr;
}

/** Crea un objeto de líneas gruesas (2 px), visibles también en celular. */
function crearLineas(color, ancho, enPlanta) {
  const material = new LineMaterial({ color, linewidth: ancho, depthTest: !enPlanta });
  const lineas = new LineSegments2(new LineSegmentsGeometry(), material);
  lineas.frustumCulled = false; // cambian a menudo; que Three no las oculte por error
  lineas.renderOrder = 10; // encima de los puntos
  lineas.visible = false;
  return lineas;
}

/** Textura de un cuadrito hueco para marcar la referencia a objetos. */
function texturaCuadro() {
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = 32;
  const g = lienzo.getContext('2d');
  g.strokeStyle = COLOR_IMAN;
  g.lineWidth = 4;
  g.strokeRect(4, 4, 24, 24);
  return new THREE.CanvasTexture(lienzo);
}

export default function CapaDibujo({ ctx, entidades, previa, referencia, cota }) {
  // Objetos de Three que se crean una vez por escena.
  const [capa, setCapa] = useState(null);

  // 1) Cuando el visor crea una escena nueva (cambian puntos o modo 2D/3D),
  //    le agregamos nuestro grupo de objetos.
  useEffect(() => {
    if (!ctx) return;
    const enPlanta = ctx.modo === '2d';
    const grupo = new THREE.Group();
    const dibujo = crearLineas(COLOR_DIBUJO, 2, enPlanta);
    const previaObj = crearLineas(COLOR_PREVIA, 1.5, enPlanta);
    const iman = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3)),
      new THREE.PointsMaterial({ size: 18, sizeAttenuation: false, map: texturaCuadro(), transparent: true, depthTest: false }),
    );
    iman.frustumCulled = false;
    iman.renderOrder = 20;
    iman.visible = false;
    grupo.add(dibujo, previaObj, iman);
    ctx.escena.add(grupo);
    setCapa({ dibujo, previaObj, iman, aEscena: ctx.aEscena });
    return () => {
      ctx.escena.remove(grupo);
      dibujo.geometry.dispose(); dibujo.material.dispose();
      previaObj.geometry.dispose(); previaObj.material.dispose();
      iman.geometry.dispose(); iman.material.map.dispose(); iman.material.dispose();
      setCapa(null);
    };
  }, [ctx]);

  // 2) Entidades guardadas: solo se recalculan cuando cambia el dibujo.
  useEffect(() => {
    if (!capa) return;
    ponerTramos(capa.dibujo, aTramos(entidades, capa.aEscena, cota));
  }, [capa, entidades, cota]);

  // 3) Línea elástica y marcador: cambian con cada movimiento del cursor.
  useEffect(() => {
    if (!capa) return;
    ponerTramos(capa.previaObj, aTramos(previa, capa.aEscena, cota));
    if (referencia) {
      const v = capa.aEscena(referencia.punto.x, referencia.punto.y, cota);
      capa.iman.geometry.attributes.position.setXYZ(0, v.x, v.y, v.z);
      capa.iman.geometry.attributes.position.needsUpdate = true;
      capa.iman.visible = true;
    } else {
      capa.iman.visible = false;
    }
  }, [capa, previa, referencia, cota]);

  return null;
}

// Reemplaza la geometría de un objeto de líneas gruesas.
function ponerTramos(lineas, arr) {
  lineas.visible = arr.length > 0;
  if (!lineas.visible) return;
  lineas.geometry.dispose();
  lineas.geometry = new LineSegmentsGeometry().setPositions(arr);
}
