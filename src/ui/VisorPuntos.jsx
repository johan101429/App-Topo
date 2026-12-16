// ─────────────────────────────────────────────────────────────
// ui/VisorPuntos.jsx
// Muestra una nube de puntos topográficos en 3D con Three.js.
// Recibe los puntos ya leídos (desde core/puntos.js) por props.
//
// Props:
//   puntos        arreglo de { p, n, e, z, d }
//   etiquetas     true para mostrar "número · cota" sobre cada punto
//   seleccionado  índice del punto seleccionado (o null)
//   onSeleccionar función que recibe el índice del punto tocado (o null)
// ─────────────────────────────────────────────────────────────
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { limites } from '../core/puntos.js';

// Distancia máxima (en píxeles de pantalla) entre el dedo/ratón y un punto
// para considerarlo "tocado". En celular el dedo es impreciso, así que es generosa.
const RADIO_TOQUE_PX = 22;

export default function VisorPuntos({ puntos, etiquetas, seleccionado, onSeleccionar }) {
  // Referencia al <div> donde Three.js pondrá su <canvas>.
  const contenedorRef = useRef(null);

  // Aquí guardamos objetos de la escena que otros efectos necesitan tocar
  // (etiquetas y resaltado) sin tener que reconstruir toda la escena.
  const escenaRef = useRef(null);

  // Guardamos la última función onSeleccionar para usarla dentro de los
  // eventos sin reconstruir la escena cada vez que cambie.
  const onSeleccionarRef = useRef(onSeleccionar);
  onSeleccionarRef.current = onSeleccionar;

  // ── Efecto 1: crea la escena cada vez que cambian los puntos ──
  useEffect(() => {
    const contenedor = contenedorRef.current;
    const ancho = contenedor.clientWidth;
    const alto = contenedor.clientHeight;

    // 1) Escena, cámara y "renderer" (el que dibuja en pantalla).
    const escena = new THREE.Scene();
    escena.background = new THREE.Color('#1e1e24');

    const camara = new THREE.PerspectiveCamera(50, ancho / alto, 0.1, 1e7);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(ancho, alto);
    contenedor.appendChild(renderer.domElement);

    // Segundo "renderer" para las etiquetas: dibuja <div> HTML encima del canvas,
    // ubicados en la posición 3D de cada punto.
    const rendererEtiquetas = new CSS2DRenderer();
    rendererEtiquetas.setSize(ancho, alto);
    Object.assign(rendererEtiquetas.domElement.style, {
      position: 'absolute', top: '0', left: '0', pointerEvents: 'none',
    });
    contenedor.appendChild(rendererEtiquetas.domElement);

    // 2) Controles para girar, desplazar y hacer zoom (ratón o dedos).
    const controles = new OrbitControls(camara, renderer.domElement);
    controles.enableDamping = true;

    // Grupo que contendrá las etiquetas (se llena en el efecto 2).
    const grupoEtiquetas = new THREE.Group();
    escena.add(grupoEtiquetas);

    // Punto resaltado: un solo punto blanco, más grande, que movemos al seleccionado.
    const geoResaltado = new THREE.BufferGeometry();
    geoResaltado.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
    const resaltado = new THREE.Points(
      geoResaltado,
      new THREE.PointsMaterial({ size: 14, sizeAttenuation: false, color: '#ffffff' })
    );
    resaltado.visible = false;
    resaltado.frustumCulled = false; // su posición cambia; que Three no lo oculte por error
    escena.add(resaltado);

    let posiciones = new Float32Array(0);
    const lim = limites(puntos);
    if (lim) {
      const { centro } = lim;

      // 3) Pasamos los puntos a un arreglo plano [x,y,z, x,y,z, ...].
      //
      // IMPORTANTE: restamos el centro. Las coordenadas reales (p. ej. CTM12)
      // son del orden de millones de metros y la tarjeta de video trabaja con
      // números de 32 bits: sin restar el centro los puntos "tiemblan".
      //
      // Ejes: en Three.js el eje vertical es Y. Por eso:
      //   x =  Este,   y = Cota,   z = -Norte  (el norte queda "hacia el fondo")
      posiciones = new Float32Array(puntos.length * 3);
      const colores = new Float32Array(puntos.length * 3);
      const rangoZ = lim.max.z - lim.min.z || 1;
      const color = new THREE.Color();

      puntos.forEach((pt, i) => {
        posiciones[i * 3 + 0] = pt.e - centro.e;
        posiciones[i * 3 + 1] = pt.z - centro.z;
        posiciones[i * 3 + 2] = -(pt.n - centro.n);

        // Color según la cota: azul (bajo) → rojo (alto).
        const t = (pt.z - lim.min.z) / rangoZ;
        color.setHSL(0.66 * (1 - t), 0.9, 0.55);
        colores[i * 3 + 0] = color.r;
        colores[i * 3 + 1] = color.g;
        colores[i * 3 + 2] = color.b;
      });

      const geometria = new THREE.BufferGeometry();
      geometria.setAttribute('position', new THREE.BufferAttribute(posiciones, 3));
      geometria.setAttribute('color', new THREE.BufferAttribute(colores, 3));

      // sizeAttenuation: false → cada punto mide siempre 6 píxeles, sin importar el zoom.
      const material = new THREE.PointsMaterial({ size: 6, sizeAttenuation: false, vertexColors: true });
      escena.add(new THREE.Points(geometria, material));

      // 4) Una cuadrícula a la cota mínima para tener referencia del "piso".
      const tamano = Math.max(lim.max.e - lim.min.e, lim.max.n - lim.min.n, 1);
      const grilla = new THREE.GridHelper(tamano * 1.2, 10, '#555', '#333');
      grilla.position.y = lim.min.z - centro.z;
      escena.add(grilla);

      // 5) Colocamos la cámara para ver toda la nube en diagonal.
      camara.position.set(tamano * 0.8, tamano * 0.8, tamano * 0.8);
      controles.target.set(0, 0, 0);
      controles.update();
    }

    // 6) Tocar un punto. Distinguimos "tocar" de "arrastrar para girar":
    //    si el dedo/ratón se movió menos de 6 px entre bajar y subir, es un toque.
    let inicio = null;
    const alBajar = (ev) => { inicio = { x: ev.clientX, y: ev.clientY }; };
    const alSubir = (ev) => {
      if (!inicio) return;
      const movido = Math.hypot(ev.clientX - inicio.x, ev.clientY - inicio.y);
      inicio = null;
      if (movido > 6) return;

      // Buscamos el punto más cercano en PANTALLA (no en 3D): proyectamos
      // cada punto a píxeles y medimos la distancia al toque.
      const rect = renderer.domElement.getBoundingClientRect();
      const tx = ev.clientX - rect.left;
      const ty = ev.clientY - rect.top;
      const v = new THREE.Vector3();
      let mejor = null;
      let mejorDist = RADIO_TOQUE_PX;
      for (let i = 0; i < posiciones.length / 3; i++) {
        v.set(posiciones[i * 3], posiciones[i * 3 + 1], posiciones[i * 3 + 2]).project(camara);
        if (v.z > 1) continue; // detrás de la cámara
        const sx = (v.x + 1) / 2 * rect.width;
        const sy = (1 - v.y) / 2 * rect.height;
        const d = Math.hypot(sx - tx, sy - ty);
        if (d < mejorDist) { mejorDist = d; mejor = i; }
      }
      onSeleccionarRef.current?.(mejor); // null si tocó en un lugar vacío
    };
    renderer.domElement.addEventListener('pointerdown', alBajar);
    renderer.domElement.addEventListener('pointerup', alSubir);

    escenaRef.current = { grupoEtiquetas, resaltado, posiciones };

    // 7) Bucle de dibujo: se repite en cada cuadro de pantalla.
    let idAnimacion;
    const animar = () => {
      idAnimacion = requestAnimationFrame(animar);
      controles.update();
      renderer.render(escena, camara);
      if (grupoEtiquetas.children.length > 0) rendererEtiquetas.render(escena, camara);
    };
    animar();

    // 8) Si cambia el tamaño del visor, ajustamos cámara y lienzos.
    const alRedimensionar = () => {
      const w = contenedor.clientWidth;
      const h = contenedor.clientHeight;
      if (!w || !h) return;
      camara.aspect = w / h;
      camara.updateProjectionMatrix();
      renderer.setSize(w, h);
      rendererEtiquetas.setSize(w, h);
    };
    const observador = new ResizeObserver(alRedimensionar);
    observador.observe(contenedor);

    // Limpieza: liberamos memoria de la tarjeta de video al desmontar.
    return () => {
      cancelAnimationFrame(idAnimacion);
      observador.disconnect();
      renderer.domElement.removeEventListener('pointerdown', alBajar);
      renderer.domElement.removeEventListener('pointerup', alSubir);
      controles.dispose();
      escena.traverse((obj) => {
        obj.geometry?.dispose();
        obj.material?.dispose();
      });
      renderer.dispose();
      contenedor.removeChild(renderer.domElement);
      contenedor.removeChild(rendererEtiquetas.domElement);
      escenaRef.current = null;
    };
  }, [puntos]);

  // ── Efecto 2: crea o quita las etiquetas "número · cota" ──
  useEffect(() => {
    const ref = escenaRef.current;
    if (!ref) return;
    const { grupoEtiquetas, posiciones } = ref;
    if (etiquetas) {
      puntos.forEach((pt, i) => {
        const div = document.createElement('div');
        div.className = 'etiqueta-punto';
        div.textContent = `${pt.p} · ${pt.z.toFixed(2)}`;
        const etiqueta = new CSS2DObject(div);
        etiqueta.position.set(posiciones[i * 3], posiciones[i * 3 + 1], posiciones[i * 3 + 2]);
        etiqueta.center.set(-0.1, 1.2); // un poco arriba y a la derecha del punto
        grupoEtiquetas.add(etiqueta);
      });
    }
    return () => {
      // CSS2DObject quita su <div> de la página al salir de la escena.
      grupoEtiquetas.clear();
      document.querySelectorAll('.etiqueta-punto').forEach((el) => el.remove());
    };
  }, [etiquetas, puntos]);

  // ── Efecto 3: mueve el resaltado al punto seleccionado ──
  useEffect(() => {
    const ref = escenaRef.current;
    if (!ref) return;
    const { resaltado, posiciones } = ref;
    if (seleccionado == null || seleccionado * 3 >= posiciones.length) {
      resaltado.visible = false;
      return;
    }
    const pos = resaltado.geometry.attributes.position;
    pos.setXYZ(0, posiciones[seleccionado * 3], posiciones[seleccionado * 3 + 1], posiciones[seleccionado * 3 + 2]);
    pos.needsUpdate = true;
    resaltado.visible = true;
  }, [seleccionado, puntos]);

  return <div ref={contenedorRef} style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }} />;
}
