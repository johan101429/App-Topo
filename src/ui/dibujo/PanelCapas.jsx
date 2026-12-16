// ─────────────────────────────────────────────────────────────
// ui/dibujo/PanelCapas.jsx
// Administrador de capas (como el "Administrador de propiedades de
// capas" de AutoCAD, pero sencillo): elegir la capa actual, ver/ocultar,
// cambiar color, renombrar, borrar y crear capas nuevas.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react';
import { CAPA_0 } from '../../core/dibujo/capas.js';

export default function PanelCapas({ dibujo }) {
  const [nombreNuevo, setNombreNuevo] = useState('');
  const [error, setError] = useState(null);
  const [editando, setEditando] = useState(null); // { viejo, texto } mientras se renombra
  const { capas, capaActual, entidades } = dibujo;

  // Cuántos objetos tiene cada capa.
  const cuenta = {};
  for (const e of entidades) cuenta[e.capa] = (cuenta[e.capa] ?? 0) + 1;

  function crear(ev) {
    ev.preventDefault();
    const err = dibujo.nuevaCapa(nombreNuevo);
    setError(err);
    if (!err) setNombreNuevo('');
  }

  function guardarNombre(ev) {
    ev.preventDefault();
    const err = dibujo.renombrar(editando.viejo, editando.texto);
    setError(err);
    if (!err) setEditando(null);
  }

  return (
    <section className="capas">
      <h3>Capas</h3>
      <ul>
        {capas.map((c) => (
          <li key={c.nombre} className={c.nombre === capaActual ? 'actual' : ''}>
            {editando?.viejo === c.nombre ? (
              <form onSubmit={guardarNombre} className="capa-renombrar">
                <input
                  autoFocus value={editando.texto} aria-label="Nuevo nombre"
                  onChange={(e) => setEditando({ ...editando, texto: e.target.value })}
                />
                <button type="submit">OK</button>
                <button type="button" onClick={() => setEditando(null)}>×</button>
              </form>
            ) : (<>
            <label className="capa-actual" title="Capa actual: los objetos nuevos van aquí">
              <input
                type="radio" name="capa-actual"
                checked={c.nombre === capaActual}
                onChange={() => dibujo.setCapaActual(c.nombre)}
              />
              <span className="capa-nombre">{c.nombre}</span>
              <small>{cuenta[c.nombre] ?? 0}</small>
            </label>
            <input
              type="color" value={c.color} aria-label={`Color de ${c.nombre}`}
              onChange={(e) => dibujo.cambiarCapa(c.nombre, { color: e.target.value })}
            />
            <button
              type="button" aria-pressed={c.visible} title={c.visible ? 'Ocultar' : 'Mostrar'}
              onClick={() => dibujo.cambiarCapa(c.nombre, { visible: !c.visible })}
            >
              {c.visible ? 'Ver' : 'Oculta'}
            </button>
            {c.nombre !== CAPA_0 && (
              <>
                <button type="button" onClick={() => setEditando({ viejo: c.nombre, texto: c.nombre })} title="Renombrar">✎</button>
                <button type="button" onClick={() => setError(dibujo.borrarCapa(c.nombre))} title="Borrar capa vacía">🗑</button>
              </>
            )}
            </>)}
          </li>
        ))}
      </ul>
      <form onSubmit={crear} className="capa-nueva">
        <input
          value={nombreNuevo} onChange={(e) => setNombreNuevo(e.target.value)}
          placeholder="Nombre de capa nueva (ej. VIA)" aria-label="Nombre de capa nueva"
          autoCapitalize="characters"
        />
        <button type="submit">Crear</button>
      </form>
      {error && <p className="capas-error">{error}</p>}
    </section>
  );
}
