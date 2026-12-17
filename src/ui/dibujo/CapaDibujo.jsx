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
import { trazosDe, textosDe } from '../../core/dibujo/entidades.js';
import { cotaDeVertice } from '../../core/dibujo/cotas.js';
import { colorDe } from '../../core/dibujo/capas.js';

const COLOR_PREVIA = '#4fc3f7';
const COLOR_IMAN = '#ffd400';
const COLOR_ELEGIDO = '#ffd400'; // objetos elegidos para desplazar, copiar...
const SEGMENTOS_CIRCULO = 96;
const TROZOS_TRAMO = 24; // en 3D, en cuántos pedazos se parte un tramo sin cota para seguir el terreno

/**
 * Convierte entidades en una lista plana de coordenadas de escena
 * [x1,y1,z1, x2,y2,z2, ...] donde cada par de puntos es un tramo,
 * y otra lista igual con el color (r,g,b) de cada punto.
 *
 * `colorDeEnt(ent)` da el color de cada entidad (el de su capa).
 * `cotaDe(p)` dice a qué altura va cada punto:
 *  - en 2D da igual (se mira desde arriba);
 *  - en 3D es la cota del vértice o la del terreno (ver core/dibujo/cotas.js).
 */
function aTramos(entidades, aEscena, cotaDe, en3D, colorDeEnt) {
  const arr = [];
  const colores = [];
  const color = new THREE.Color();
  const empujar = (a, b) => {
    colores.push(color.r, color.g, color.b, color.r, color.g, color.b);
    const va = aEscena(a.x, a.y, cotaDe(a));
    const vb = aEscena(b.x, b.y, cotaDe(b));
    arr.push(va.x, va.y, va.z, vb.x, vb.y, vb.z);
  };
  for (const ent of entidades) {
    color.set(colorDeEnt(ent));
    // Círculos y arcos ya vienen partidos en muchos lados (trazosDe):
    // en 3D cada lado se apoya sobre el terreno.
    const curva = ent.tipo === 'circulo' || ent.tipo === 'arco';
    for (const trazo of trazosDe(ent, SEGMENTOS_CIRCULO)) {
      for (let i = 0; i < trazo.length - 1; i++) {
        const a = trazo[i], b = trazo[i + 1];
        const conCota = typeof a.z === 'number' && typeof b.z === 'number';
        if (!en3D || conCota || curva) {
          // Ambos extremos tienen cota real: tramo recto en 3D (como una polilínea 3D).
          empujar(a, b);
        } else {
          // Falta alguna cota: partimos el tramo en pedazos que siguen el terreno.
          // Los extremos con cota la conservan; los puntos intermedios van al terreno.
          let previo = a;
          for (let k = 1; k <= TROZOS_TRAMO; k++) {
            const t = k / TROZOS_TRAMO;
            const p = k === TROZOS_TRAMO ? b : { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
            empujar(previo, p);
            previo = p;
          }
        }
      }
    }
  }
  return { arr, colores };
}

// La altura de un texto (como en AutoCAD) es la de las MAYÚSCULAS; la
// letra completa (con espacio arriba y abajo) mide más o menos 1/0.72 de eso.
const PROPORCION_MAYUSCULA = 0.72;
const PX_LETRA = 64; // resolución con la que se pinta cada texto

/**
 * Crea un texto "pegado al plano": un rectángulo con la palabra pintada,
 * del tamaño real en metros (crece y se achica con el zoom, como en un plano).
 */
function crearTexto3D(t, color, aEscena, cota) {
  const fuente = `${PX_LETRA}px Arial, Helvetica, sans-serif`;
  const lienzo = document.createElement('canvas');
  const g = lienzo.getContext('2d');
  g.font = fuente;
  const anchoPx = Math.max(Math.ceil(g.measureText(t.texto).width), 1);
  const altoPx = Math.ceil(PX_LETRA * 1.25);
  lienzo.width = anchoPx + 8;
  lienzo.height = altoPx;
  g.font = fuente;
  g.fillStyle = '#ffffff';
  g.textBaseline = 'alphabetic';
  const base = Math.round(PX_LETRA * 0.95); // línea donde se apoyan las letras
  g.fillText(t.texto, 4, base);

  // Metros por píxel del lienzo: la mayúscula (≈0.72 de la letra) mide t.altura.
  const m = t.altura / (PX_LETRA * PROPORCION_MAYUSCULA);
  const ancho = lienzo.width * m, alto = lienzo.height * m;
  const textura = new THREE.CanvasTexture(lienzo);
  textura.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: textura, color, transparent: true, depthTest: false, side: THREE.DoubleSide });
  const malla = new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), material);

  // Corremos el rectángulo para que el punto de inserción quede en la base
  // del texto (a la izquierda, o al centro si va centrado).
  const x0 = t.alineacion === 'centro' ? 0 : ancho / 2 - 4 * m;
  const y0 = alto / 2 - base * m;
  malla.position.set(x0, y0, 0);
  // El plano del texto es horizontal: lo acostamos (de XY a XZ).
  const acostado = new THREE.Group();
  acostado.rotation.x = -Math.PI / 2;
  acostado.add(malla);
  const grupo = new THREE.Group();
  grupo.add(acostado);
  grupo.position.copy(aEscena(t.posicion.x, t.posicion.y, cota));
  grupo.rotation.y = (t.angulo ?? 0) * (Math.PI / 180); // girar en planta (antihorario)
  grupo.renderOrder = 11;
  malla.renderOrder = 11;
  return grupo;
}

/** Crea un objeto de líneas gruesas (2 px), visibles también en celular. */
function crearLineas(color, ancho) {
  // depthTest: false → siempre se ven encima de los puntos, también en 3D.
  // vertexColors: el color viene de cada tramo (el de su capa); `color` lo multiplica.
  const material = new LineMaterial({ color, linewidth: ancho, depthTest: false, vertexColors: true });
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

export default function CapaDibujo({ ctx, entidades, capas, previa, referencia, puntos, tin, resaltadas = [] }) {
  // Objetos de Three que se crean una vez por escena.
  const [capa, setCapa] = useState(null);

  // 1) Cuando el visor crea una escena nueva (cambian puntos o modo 2D/3D),
  //    le agregamos nuestro grupo de objetos.
  useEffect(() => {
    if (!ctx) return;
    const en3D = ctx.modo === '3d';
    const grupo = new THREE.Group();
    const dibujo = crearLineas('#ffffff', en3D ? 3 : 2); // en 3D, más gruesas
    const previaObj = crearLineas('#ffffff', 1.5);
    const iman = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3)),
      new THREE.PointsMaterial({ size: 18, sizeAttenuation: false, map: texturaCuadro(), transparent: true, depthTest: false }),
    );
    iman.frustumCulled = false;
    iman.renderOrder = 20;
    iman.visible = false;
    const textos = new THREE.Group(); // textos y medidas de las cotas
    grupo.add(dibujo, previaObj, iman, textos);
    ctx.escena.add(grupo);
    setCapa({ dibujo, previaObj, iman, textos, aEscena: ctx.aEscena, en3D });
    return () => {
      ctx.escena.remove(grupo);
      vaciarTextos(textos);
      dibujo.geometry.dispose(); dibujo.material.dispose();
      previaObj.geometry.dispose(); previaObj.material.dispose();
      iman.geometry.dispose(); iman.material.map.dispose(); iman.material.dispose();
      setCapa(null);
    };
  }, [ctx]);

  // 2) Entidades guardadas: solo se recalculan cuando cambia el dibujo.
  useEffect(() => {
    if (!capa) return;
    // En 2D la altura no importa (vista desde arriba): va a la cota central.
    // En 3D cada punto va a su cota o a la del terreno (sobre el TIN si existe).
    const cotaDe = capa.en3D ? (p) => cotaDeVertice(p, puntos, 0, tin) : () => undefined;
    const elegidas = new Set(resaltadas);
    const color = (e) => (elegidas.has(e.id) ? COLOR_ELEGIDO : colorDe(e, capas));
    ponerTramos(capa.dibujo, aTramos(entidades, capa.aEscena, cotaDe, capa.en3D, color));
    vaciarTextos(capa.textos);
    for (const ent of entidades) {
      for (const t of textosDe(ent)) {
        if (!t.texto) continue;
        capa.textos.add(crearTexto3D(t, color(ent), capa.aEscena, cotaDe(t.posicion)));
      }
    }
  }, [capa, entidades, capas, puntos, tin, resaltadas.join(',')]);

  // 3) Línea elástica y marcador: cambian con cada movimiento del cursor.
  useEffect(() => {
    if (!capa) return;
    // La vista previa y el imán solo existen mientras se dibuja (en 2D).
    ponerTramos(capa.previaObj, aTramos(previa, capa.aEscena, () => undefined, false, () => COLOR_PREVIA));
    if (referencia) {
      const v = capa.aEscena(referencia.punto.x, referencia.punto.y);
      capa.iman.geometry.attributes.position.setXYZ(0, v.x, v.y, v.z);
      capa.iman.geometry.attributes.position.needsUpdate = true;
      capa.iman.visible = true;
    } else {
      capa.iman.visible = false;
    }
  }, [capa, previa, referencia]);

  return null;
}

// Quita los textos de la escena y libera su memoria.
function vaciarTextos(grupo) {
  grupo.traverse((o) => {
    if (o.isMesh) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); }
  });
  grupo.clear();
}

// Reemplaza la geometría de un objeto de líneas gruesas.
function ponerTramos(lineas, { arr, colores }) {
  lineas.visible = arr.length > 0;
  if (!lineas.visible) return;
  lineas.geometry.dispose();
  lineas.geometry = new LineSegmentsGeometry().setPositions(arr).setColors(colores);
}
