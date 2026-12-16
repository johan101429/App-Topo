// ─────────────────────────────────────────────────────────────
// ui/dibujo/useDibujo.js
// "Hook" de React que guarda el estado del dibujo y traduce los
// toques/clics/teclas a eventos para core/dibujo/comandos.js.
//
// App.jsx lo usa así:
//   const dibujo = useDibujo(puntos);
//   <VisorPuntos alTocarPlano={dibujo.alTocarPlano} ... />
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react';
import { procesar, ESTADO_INICIAL, mensajeDe, ultimoPunto, vistaPrevia } from '../../core/dibujo/comandos.js';
import { buscarReferencia } from '../../core/dibujo/referencias.js';
import { aplicarOrto } from '../../core/dibujo/coordenadas.js';

// Referencias encendidas al empezar (como los valores por defecto de AutoCAD,
// más los puntos topográficos, que es lo que más se usa aquí).
const ACTIVAS_INICIALES = ['punto', 'extremo', 'medio', 'centro', 'interseccion'];

// Radio de "imán" en píxeles: el dedo es menos preciso que el ratón.
const IMAN_PX = { mouse: 12, touch: 28, pen: 16 };

export function useDibujo(puntos) {
  const [entidades, setEntidades] = useState([]); // el dibujo
  const [historial, setHistorial] = useState([]); // versiones anteriores, para Deshacer
  const [cmd, setCmd] = useState(ESTADO_INICIAL); // comando en curso
  const [cursor, setCursor] = useState(null); // posición actual ya imantada
  const [referencia, setReferencia] = useState(null); // imán encontrado (o null)
  const [error, setError] = useState(null);
  const [activas, setActivas] = useState(ACTIVAS_INICIALES);
  const [orto, setOrto] = useState(false);

  // Aplica un evento al comando y guarda las entidades nuevas.
  function enviar(evento) {
    const r = procesar(cmd, evento);
    setCmd(r.estado);
    setError(r.error);
    if (r.nuevas.length > 0 || r.eliminar.length > 0) {
      setHistorial((h) => [...h, entidades]);
      setEntidades(entidades.filter((e) => !r.eliminar.includes(e.id)).concat(r.nuevas));
    }
    if (!r.estado.comando) setReferencia(null);
    return r;
  }

  // Convierte la posición del puntero en el punto que se usará:
  // primero el imán (referencia a objetos), si no hay, el modo orto.
  function resolver(e, n, info) {
    const crudo = { x: e, y: n };
    const ultimo = ultimoPunto(cmd);
    const tolerancia = (IMAN_PX[info?.tipoPuntero] ?? 16) * (info?.metrosPorPixel || 0);
    const ref = buscarReferencia(crudo, { entidades, puntosTopo: puntos, tolerancia, activas, ultimo });
    if (ref) return { punto: ref.punto, ref };
    return { punto: orto ? aplicarOrto(crudo, ultimo) : crudo, ref: null };
  }

  function alMoverPuntero(e, n, info) {
    if (!cmd.comando) return;
    const { punto, ref } = resolver(e, n, info);
    setCursor(punto);
    setReferencia(ref);
  }

  function alTocarPlano(e, n, info) {
    if (!cmd.comando) return;
    const { punto, ref } = resolver(e, n, info);
    setCursor(punto);
    setReferencia(ref);
    enviar({ tipo: 'punto', punto });
  }

  // Deshacer: dentro de un comando quita el último punto; si no, la última acción.
  function deshacer() {
    if (cmd.comando && cmd.puntos.length > 0) return enviar({ tipo: 'deshacer' });
    if (historial.length === 0) return;
    setEntidades(historial[historial.length - 1]);
    setHistorial(historial.slice(0, -1));
  }

  // Teclado (computador): Esc cancela, Enter termina.
  useEffect(() => {
    const alTeclear = (ev) => {
      if (ev.target.tagName === 'INPUT') return; // la barra de comandos lo maneja
      if (ev.key === 'Escape') enviar({ tipo: 'cancelar' });
      if (ev.key === 'Enter' && cmd.comando) enviar({ tipo: 'enter' });
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  });

  return {
    entidades,
    comando: cmd.comando,
    numPuntos: cmd.puntos.length,
    mensaje: mensajeDe(cmd),
    error,
    cursor,
    referencia,
    previa: vistaPrevia(cmd, cursor),
    activas,
    setActivas,
    orto,
    setOrto,
    puedeDeshacer: historial.length > 0 || cmd.puntos.length > 0,
    iniciar: (comando) => { setCursor(null); enviar({ tipo: 'iniciar', comando }); },
    escribir: (texto) => enviar({ tipo: 'texto', texto, cursor }),
    terminar: () => enviar({ tipo: 'enter' }),
    cancelar: () => enviar({ tipo: 'cancelar' }),
    deshacer,
    alMoverPuntero,
    alTocarPlano,
  };
}
