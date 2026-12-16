// ─────────────────────────────────────────────────────────────
// ui/VisorPuntos.jsx
// Muestra una nube de puntos topográficos en 3D con Three.js.
// Recibe los puntos ya leídos (desde core/puntos.js) por props.
// ─────────────────────────────────────────────────────────────
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { limites } from '../core/puntos.js';

export default function VisorPuntos({ puntos }) {
  // Referencia al <div> donde Three.js pondrá su <canvas>.
  const contenedorRef = useRef(null);

  // Este efecto crea la escena cada vez que cambian los puntos
  // y la destruye al salir (la función que devuelve al final).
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

    // 2) Controles para girar (clic izq.), desplazar (clic der.) y hacer zoom (rueda).
    const controles = new OrbitControls(camara, renderer.domElement);
    controles.enableDamping = true;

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
      const posiciones = new Float32Array(puntos.length * 3);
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

    // 6) Bucle de dibujo: se repite en cada cuadro de pantalla.
    let idAnimacion;
    const animar = () => {
      idAnimacion = requestAnimationFrame(animar);
      controles.update();
      renderer.render(escena, camara);
    };
    animar();

    // 7) Si cambia el tamaño de la ventana, ajustamos cámara y lienzo.
    const alRedimensionar = () => {
      const w = contenedor.clientWidth;
      const h = contenedor.clientHeight;
      camara.aspect = w / h;
      camara.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', alRedimensionar);

    // Limpieza: liberamos memoria de la tarjeta de video al desmontar.
    return () => {
      cancelAnimationFrame(idAnimacion);
      window.removeEventListener('resize', alRedimensionar);
      controles.dispose();
      escena.traverse((obj) => {
        obj.geometry?.dispose();
        obj.material?.dispose();
      });
      renderer.dispose();
      contenedor.removeChild(renderer.domElement);
    };
  }, [puntos]);

  return <div ref={contenedorRef} style={{ width: '100%', height: '100%' }} />;
}
