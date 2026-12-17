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
import { pideObjeto, pideTextoLibre, ayudaEntrada } from '../../core/dibujo/comandosEdicion.js';
import { buscarReferencia } from '../../core/dibujo/referencias.js';
import { aplicarOrto } from '../../core/dibujo/coordenadas.js';
import {
  capasIniciales, crearCapa, cambiarCapa, verTodas, renombrarCapa, eliminarCapa, entidadesVisibles, CAPA_0,
} from '../../core/dibujo/capas.js';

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
  const [capas, setCapas] = useState(capasIniciales);
  const [capaActual, setCapaActual] = useState(CAPA_0); // donde caen los objetos nuevos
  // Altura (en metros reales) de los textos y cotas nuevos. Para un plano a
  // escala 1:500, 1 m de altura se imprime de 2 mm.
  const [alturaTexto, setAlturaTexto] = useState(1);

  // Solo se ven (y se imantan) los objetos de capas visibles.
  const visibles = entidadesVisibles(entidades, capas);

  // Lo que los comandos necesitan saber del dibujo: los objetos que se ven
  // (para tocarlos y recortar contra ellos), la capa actual (ahí caen los
  // objetos nuevos) y la altura de los textos.
  const ctx = { entidades: visibles, capa: capaActual, alturaTexto };

  // Aplica un evento al comando y guarda las entidades nuevas.
  function enviar(evento) {
    const r = procesar(cmd, evento, ctx);
    setCmd(r.estado);
    setError(r.error);
    if (r.nuevas.length > 0 || r.eliminar.length > 0) {
      setHistorial((h) => [...h, entidades]);
      // Lo modificado (desplazar, recortar...) reemplaza al original.
      setEntidades(entidades.filter((e) => !r.eliminar.includes(e.id)).concat(r.nuevas));
    }
    if (!r.estado.comando) setReferencia(null);
    return r;
  }

  // Convierte la posición del puntero en el punto que se usará:
  // primero el imán (referencia a objetos), si no hay, el modo orto.
  // Si el comando pide tocar un OBJETO (no un punto), no se usa el imán.
  function resolver(e, n, info) {
    const crudo = { x: e, y: n };
    const ultimo = ultimoPunto(cmd);
    const tolerancia = (IMAN_PX[info?.tipoPuntero] ?? 16) * (info?.metrosPorPixel || 0);
    if (pideObjeto(cmd)) return { punto: crudo, crudo, tolerancia, ref: null };
    const ref = buscarReferencia(crudo, { entidades: visibles, puntosTopo: puntos, tolerancia, activas, ultimo });
    if (ref) return { punto: ref.punto, crudo, tolerancia, ref };
    return { punto: orto ? aplicarOrto(crudo, ultimo) : crudo, crudo, tolerancia, ref: null };
  }

  function alMoverPuntero(e, n, info) {
    if (!cmd.comando) return;
    const { punto, ref } = resolver(e, n, info);
    setCursor(punto);
    setReferencia(ref);
  }

  function alTocarPlano(e, n, info) {
    if (!cmd.comando) return;
    const { punto, crudo, tolerancia, ref } = resolver(e, n, info);
    setCursor(punto);
    setReferencia(ref);
    enviar({ tipo: 'punto', punto, crudo, tolerancia });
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

  // ── Capas ── cada función devuelve un mensaje de error o null.
  function nuevaCapa(nombre, color) {
    const r = crearCapa(capas, nombre, color);
    if (!r.error) {
      setCapas(r.capas);
      setCapaActual(r.capas[r.capas.length - 1].nombre); // la nueva queda como actual
    }
    return r.error;
  }
  function renombrar(viejo, nuevo) {
    const r = renombrarCapa(capas, entidades, viejo, nuevo);
    if (!r.error) {
      setCapas(r.capas);
      setEntidades(r.entidades);
      setHistorial([]); // las versiones viejas tienen el nombre anterior
      const i = capas.findIndex((c) => c.nombre === viejo);
      if (capaActual === viejo) setCapaActual(r.capas[i].nombre);
    }
    return r.error;
  }
  function borrarCapa(nombre) {
    const r = eliminarCapa(capas, entidades, nombre);
    if (!r.error) {
      setCapas(r.capas);
      if (capaActual === nombre) setCapaActual(CAPA_0);
    }
    return r.error;
  }

  // Reemplaza todo el dibujo (al abrir un proyecto o restaurar el autoguardado).
  function cargar(p) {
    setCmd(ESTADO_INICIAL);
    setEntidades(p.entidades ?? []);
    setCapas(p.capas ?? capasIniciales());
    setCapaActual(p.capaActual ?? CAPA_0);
    setAlturaTexto(p.alturaTexto > 0 ? p.alturaTexto : 1);
    setHistorial([]);
    setReferencia(null);
    setError(null);
  }

  // Agrega objetos traídos de otro archivo (p. ej. un DXF). Se puede deshacer.
  // Las capas nuevas se suman; las que ya existen conservan su color.
  function agregar(nuevas, capasNuevas = []) {
    const faltan = capasNuevas.filter((c) => !capas.some((x) => x.nombre === c.nombre));
    if (faltan.length) setCapas([...capas, ...faltan]);
    if (nuevas.length) {
      setHistorial((h) => [...h, entidades]);
      setEntidades([...entidades, ...nuevas]);
    }
  }

  return {
    agregar,
    entidades,
    visibles,
    capas,
    capaActual,
    setCapaActual,
    nuevaCapa,
    renombrar,
    borrarCapa,
    cambiarCapa: (nombre, cambios) => setCapas(cambiarCapa(capas, nombre, cambios)),
    verTodas: (visible) => setCapas(verTodas(capas, visible)),
    cargar,
    comando: cmd.comando,
    numPuntos: cmd.puntos.length,
    mensaje: mensajeDe(cmd),
    error,
    cursor,
    referencia,
    previa: vistaPrevia(cmd, cursor, ctx),
    // Objetos elegidos en el comando actual (se pintan resaltados).
    resaltadas: cmd.objetivo ? [...cmd.seleccion, cmd.objetivo] : cmd.seleccion,
    pideTextoLibre: pideTextoLibre(cmd),
    ayudaEntrada: ayudaEntrada(cmd),
    fase: cmd.fase,
    alturaTexto,
    setAlturaTexto,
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
