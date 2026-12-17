// ─────────────────────────────────────────────────────────────
// ui/dibujo/BarraDibujo.jsx
// Herramientas flotantes sobre el plano (diseño "lienzo limpio"):
// - barra de herramientas: a la izquierda en computador, abajo en celular;
// - capa actual: arriba a la derecha (abajo a la derecha en celular);
// - "línea de comandos" (como la de AutoCAD) abajo al centro, o arriba en celular.
// Botones grandes, pensados para usarse con el dedo.
// ─────────────────────────────────────────────────────────────
import { useEffect, useRef, useState } from 'react';
import Icono from '../Icono.jsx';
import { TIPOS_REFERENCIA, NOMBRES_REFERENCIA } from '../../core/dibujo/referencias.js';

// Las herramientas van en tres grupos para que quepan en el celular.
export const GRUPOS = [
  {
    id: 'dibujar', texto: 'Dibujar', herramientas: [
      { id: 'linea', texto: 'Línea', icono: 'linea' },
      { id: 'polilinea', texto: 'Polilínea', icono: 'polilinea' },
      { id: 'circulo', texto: 'Círculo', icono: 'circulo' },
    ],
  },
  {
    id: 'editar', texto: 'Editar', herramientas: [
      { id: 'mover', texto: 'Desplazar', icono: 'mover' },
      { id: 'copiar', texto: 'Copiar', icono: 'copiar' },
      { id: 'recortar', texto: 'Recortar', icono: 'recortar' },
      { id: 'equidistancia', texto: 'Equidist.', icono: 'equidistancia' },
      { id: 'borrar', texto: 'Borrar', icono: 'borrar' },
    ],
  },
  {
    id: 'anotar', texto: 'Anotar', herramientas: [
      { id: 'texto', texto: 'Texto', icono: 'texto' },
      { id: 'cota', texto: 'Cota', icono: 'cota' },
    ],
  },
];

// Comandos que dibujan con varios puntos (tienen "Terminar" y "Cerrar").
const CON_CERRAR = ['linea', 'polilinea'];

const fmt = (x) => x.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function BarraDibujo({ dibujo, alElegirHerramienta }) {
  const [texto, setTexto] = useState('');
  const [verRefs, setVerRefs] = useState(false);
  const [grupoId, setGrupoId] = useState('dibujar');
  const grupo = GRUPOS.find((g) => g.id === grupoId);
  const entradaRef = useRef(null);
  const { comando, referencia, cursor } = dibujo;

  // En computador ponemos el foco en la caja de texto al elegir herramienta,
  // para poder escribir coordenadas directo. En celular no (abriría el teclado).
  // Al escribir un TEXTO sí se abre el teclado (hace falta para escribirlo).
  useEffect(() => {
    if (comando && window.matchMedia('(pointer: fine)').matches) entradaRef.current?.focus();
  }, [comando]);
  useEffect(() => {
    if (dibujo.pideTextoLibre) entradaRef.current?.focus();
  }, [dibujo.pideTextoLibre]);

  function enviarTexto(ev) {
    ev.preventDefault();
    dibujo.escribir(texto);
    setTexto('');
  }

  // Botones rápidos para los símbolos que cuesta encontrar en el teclado del celular.
  const insertar = (s) => { setTexto((t) => t + s); entradaRef.current?.focus(); };

  function alternarRef(tipo) {
    const set = new Set(dibujo.activas);
    if (set.has(tipo)) set.delete(tipo); else set.add(tipo);
    dibujo.setActivas([...set]);
  }

  return (
    <div className="dibujo">
      <div className="herramientas-flotantes" role="toolbar" aria-label="Herramientas de dibujo">
        <div className="grupos-herramientas" role="tablist" aria-label="Tipo de herramienta">
          {GRUPOS.map((g) => (
            <button
              key={g.id} type="button" role="tab" aria-selected={g.id === grupoId}
              onClick={() => setGrupoId(g.id)}
            >
              {g.texto}
            </button>
          ))}
        </div>
        {grupo.herramientas.map((h) => (
          <button key={h.id} type="button" aria-pressed={comando === h.id} onClick={() => alElegirHerramienta(h.id)}>
            <Icono nombre={h.icono} /><span>{h.texto}</span>
          </button>
        ))}
        <span className="separador" />
        <button type="button" onClick={dibujo.deshacer} disabled={!dibujo.puedeDeshacer}>
          <Icono nombre="deshacer" /><span>Deshacer</span>
        </button>
        <button type="button" aria-pressed={verRefs} onClick={() => setVerRefs(!verRefs)} title="Referencias a objetos">
          <Icono nombre="iman" /><span>Imán</span>
        </button>
        <button type="button" aria-pressed={dibujo.orto} onClick={() => dibujo.setOrto(!dibujo.orto)}>
          <Icono nombre="orto" /><span>Orto</span>
        </button>
      </div>

      {/* Capa actual: los objetos nuevos se dibujan en ella. */}
      <label className="dibujo-capa">
        <span
          className="muestra-color"
          style={{ background: dibujo.capas.find((c) => c.nombre === dibujo.capaActual)?.color }}
        />
        <select value={dibujo.capaActual} onChange={(e) => dibujo.setCapaActual(e.target.value)} aria-label="Capa actual">
          {dibujo.capas.map((c) => <option key={c.nombre} value={c.nombre}>{c.nombre}</option>)}
        </select>
      </label>

      {verRefs && (
        <div className="dibujo-refs">
          {TIPOS_REFERENCIA.map((t) => (
            <label key={t}>
              <input type="checkbox" checked={dibujo.activas.includes(t)} onChange={() => alternarRef(t)} />
              {NOMBRES_REFERENCIA[t]}
            </label>
          ))}
        </div>
      )}

      {comando && (
        <div className="dibujo-comando">
          <div className="dibujo-mensaje">
            {dibujo.mensaje}
            {referencia && (
              <span className="dibujo-iman">
                {' '}· {NOMBRES_REFERENCIA[referencia.tipo]}
                {referencia.tipo === 'punto' && ` ${referencia.info.p} (cota ${referencia.info.z.toFixed(2)})`}
              </span>
            )}
          </div>
          {cursor && (
            <div className="dibujo-coord">
              E {fmt(cursor.x)} · N {fmt(cursor.y)}
              {typeof cursor.z === 'number' && ` · Z ${fmt(cursor.z)}`}
            </div>
          )}
          {dibujo.error && <div className="dibujo-error">{dibujo.error}</div>}

          <form onSubmit={enviarTexto} className="dibujo-entrada">
            <input
              ref={entradaRef}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') dibujo.cancelar(); }}
              placeholder={dibujo.ayudaEntrada ?? 'E,N   @dx,dy   @dist<áng'}
              autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck="false"
              aria-label="Coordenada o valor"
            />
            {!dibujo.pideTextoLibre && (
              <>
                <button type="button" onClick={() => insertar('@')}>@</button>
                <button type="button" onClick={() => insertar('<')}>&lt;</button>
              </>
            )}
            <button type="submit" className="principal">OK</button>
          </form>

          <div className="dibujo-acciones">
            {dibujo.fase === 'seleccionar' && (
              <>
                <button type="button" className="principal" onClick={dibujo.terminar}>Listo</button>
                <button type="button" onClick={() => dibujo.escribir('T')}>Todos</button>
              </>
            )}
            {CON_CERRAR.includes(comando) && <button type="button" className="principal" onClick={dibujo.terminar}>Terminar</button>}
            {CON_CERRAR.includes(comando) && (
              <button type="button" onClick={() => dibujo.escribir('C')} disabled={dibujo.numPuntos < 3}>
                Cerrar
              </button>
            )}
            <button type="button" onClick={dibujo.cancelar}>Salir</button>
          </div>
        </div>
      )}
    </div>
  );
}
