// ─────────────────────────────────────────────────────────────
// ui/planos/VistaPlano.jsx
// Vista previa del plano: dibuja en un <canvas> las mismas primitivas
// (líneas, rellenos y textos en mm) que van al PDF.
// Se muestra encima del visor mientras se está en el paso "Planos".
// Tocar la hoja la amplía (×3) en ese sitio; con la hoja ampliada se
// arrastra para moverla y otro toque la vuelve a mostrar completa.
// En computador también sirve la rueda del ratón.
// ─────────────────────────────────────────────────────────────
import { useEffect, useRef, useState } from 'react';

const MAYUSCULA = 0.718; // igual que en core/pdf.js
const css = ([r, g, b]) => `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`;

export default function VistaPlano({ plano }) {
  const contRef = useRef(null);
  const lienzoRef = useRef(null);
  const [tam, setTam] = useState({ w: 0, h: 0 });
  // Zoom: z = aumento; (cx, cy) = punto de la hoja (mm) que queda en el centro.
  const [vista, setVista] = useState(null);
  const arrastre = useRef(null);

  // Al cambiar el tamaño de hoja se vuelve a ver completa.
  const ancho = plano?.ancho, alto = plano?.alto;
  useEffect(() => setVista(null), [ancho, alto]);

  // Escala (px por mm) y desplazamiento actuales.
  function transformacion() {
    const borde = 16;
    const s0 = Math.min((tam.w - 2 * borde) / plano.ancho, (tam.h - 2 * borde) / plano.alto);
    const v = vista ?? { z: 1, cx: plano.ancho / 2, cy: plano.alto / 2 };
    const s = s0 * v.z;
    return { s, v, ox: tam.w / 2 - v.cx * s, oy: tam.h / 2 - (plano.alto - v.cy) * s };
  }

  // Medimos el espacio disponible (cambia al girar el celular o plegar el panel).
  useEffect(() => {
    const obs = new ResizeObserver(([e]) => setTam({ w: e.contentRect.width, h: e.contentRect.height }));
    obs.observe(contRef.current);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const lienzo = lienzoRef.current;
    if (!lienzo || !tam.w || !tam.h) return;
    const dpr = window.devicePixelRatio || 1;
    lienzo.width = tam.w * dpr;
    lienzo.height = tam.h * dpr;
    const g = lienzo.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, tam.w, tam.h);
    if (!plano || plano.error) return;

    // s = píxeles por milímetro (con el zoom); ox, oy = dónde cae la esquina de la hoja.
    const { s, ox, oy } = transformacion();
    // En el papel el origen está abajo; en la pantalla, arriba.
    const X = (x) => ox + x * s;
    const Y = (y) => oy + (plano.alto - y) * s;

    // Hoja blanca con sombra.
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.35)';
    g.shadowBlur = 12;
    g.fillStyle = '#fff';
    g.fillRect(ox, oy, plano.ancho * s, plano.alto * s);
    g.restore();

    for (const p of plano.poligonos) {
      g.fillStyle = css(p.color);
      g.beginPath();
      p.pts.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))));
      g.closePath();
      g.fill();
    }

    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const l of plano.lineas) {
      g.strokeStyle = css(l.color);
      g.lineWidth = Math.max(l.grosor * s, 0.4);
      g.beginPath();
      l.pts.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))));
      g.stroke();
    }

    g.textBaseline = 'alphabetic';
    for (const t of plano.textos) {
      const px = (t.altura / MAYUSCULA) * s;
      if (px < 1) continue; // tan pequeño que no se ve
      g.save();
      g.translate(X(t.x), Y(t.y));
      g.rotate((-(t.angulo ?? 0) * Math.PI) / 180); // en pantalla el giro va al revés
      g.font = `${t.negrita ? 'bold ' : ''}${px}px Helvetica, Arial, sans-serif`;
      g.textAlign = t.alineacion === 'centro' ? 'center' : 'left';
      g.fillStyle = css(t.color ?? [0, 0, 0]);
      g.fillText(t.texto, 0, 0);
      g.restore();
    }
  }, [plano, tam, vista]);

  // ── Zoom y desplazamiento con el dedo o el ratón ──
  const listo = plano && !plano.error && tam.w > 0;
  const aHoja = (ev) => {
    const { s, ox, oy } = transformacion();
    const r = lienzoRef.current.getBoundingClientRect();
    return { x: (ev.clientX - r.left - ox) / s, y: plano.alto - (ev.clientY - r.top - oy) / s };
  };
  function alBajar(ev) {
    if (!listo) return;
    arrastre.current = { x: ev.clientX, y: ev.clientY, movido: 0 };
    ev.currentTarget.setPointerCapture(ev.pointerId);
  }
  function alMover(ev) {
    const a = arrastre.current;
    if (!a || !vista) return;
    const dx = ev.clientX - a.x, dy = ev.clientY - a.y;
    a.movido += Math.abs(dx) + Math.abs(dy);
    a.x = ev.clientX; a.y = ev.clientY;
    const { s } = transformacion();
    setVista({ ...vista, cx: vista.cx - dx / s, cy: vista.cy + dy / s });
  }
  function alSubir(ev) {
    const a = arrastre.current;
    arrastre.current = null;
    if (!a || a.movido > 6) return;
    // Fue un toque: ampliar ahí, o volver a la hoja completa.
    if (vista) setVista(null);
    else { const p = aHoja(ev); setVista({ z: 3, cx: p.x, cy: p.y }); }
  }
  function alRueda(ev) {
    if (!listo) return;
    const v = vista ?? { z: 1, cx: plano.ancho / 2, cy: plano.alto / 2 };
    const z = Math.min(Math.max(v.z * (ev.deltaY < 0 ? 1.25 : 0.8), 1), 10);
    if (z === 1) { setVista(null); return; }
    // Que el punto bajo el ratón se quede quieto al hacer zoom.
    const p = aHoja(ev);
    const k = v.z / z;
    setVista({ z, cx: p.x + (v.cx - p.x) * k, cy: p.y + (v.cy - p.y) * k });
  }

  return (
    <div className="vista-plano" ref={contRef}>
      <canvas
        ref={lienzoRef} style={{ width: tam.w, height: tam.h, cursor: vista ? 'grab' : 'zoom-in', touchAction: 'none' }}
        aria-label="Vista previa del plano"
        onPointerDown={alBajar} onPointerMove={alMover} onPointerUp={alSubir} onWheel={alRueda}
      />
      {listo && <p className="vista-plano-ayuda">{vista ? 'Toca para ver la hoja completa' : 'Toca la hoja para ampliarla'}</p>}
      {plano?.error && <p className="vista-plano-aviso">{plano.error}</p>}
    </div>
  );
}
