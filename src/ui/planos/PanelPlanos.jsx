// ─────────────────────────────────────────────────────────────
// ui/planos/PanelPlanos.jsx
// Opciones del plano (paso "Planos"): papel, escala, rótulo y qué
// se dibuja. El botón descarga el PDF.
// ─────────────────────────────────────────────────────────────
import { PAPELES, ESCALAS } from '../../core/plano.js';

const CASILLAS = [
  ['puntos', 'Puntos del levantamiento'],
  ['numeros', 'Número y cota de cada punto'],
  ['curvas', 'Curvas de nivel'],
  ['objetos', 'Dibujo (capas visibles)'],
  ['cuadricula', 'Cuadrícula de coordenadas'],
  ['colores', 'Colores de las capas (si no, todo en negro)'],
];

export default function PanelPlanos({ opciones, alCambiar, plano, hayCurvas, alDescargar }) {
  const poner = (campo, valor) => alCambiar({ ...opciones, [campo]: valor });

  return (
    <>
      <label className="campo">
        Papel
        <select value={opciones.papel} onChange={(e) => poner('papel', e.target.value)}>
          {Object.entries(PAPELES).map(([id, p]) => <option key={id} value={id}>{p.nombre}</option>)}
        </select>
      </label>
      <div className="fila-opciones" role="group" aria-label="Orientación">
        {['horizontal', 'vertical'].map((o) => (
          <button key={o} type="button" aria-pressed={opciones.orientacion === o} onClick={() => poner('orientacion', o)}>
            {o === 'horizontal' ? 'Horizontal' : 'Vertical'}
          </button>
        ))}
      </div>
      <label className="campo">
        Escala
        <select value={opciones.escala} onChange={(e) => poner('escala', Number(e.target.value))}>
          <option value={0}>Ajustar a la hoja{plano && !plano.error && opciones.escala === 0 ? ` (1:${plano.escala})` : ''}</option>
          {ESCALAS.map((e) => <option key={e} value={e}>1:{e.toLocaleString('en-US')}</option>)}
        </select>
      </label>
      <label className="campo">
        Nombre del proyecto (rótulo)
        <input value={opciones.titulo} onChange={(e) => poner('titulo', e.target.value)} placeholder="Ej. Levantamiento lote 5" />
      </label>
      <label className="campo">
        Dibujó
        <input value={opciones.dibujo} onChange={(e) => poner('dibujo', e.target.value)} placeholder="Tu nombre" />
      </label>

      {CASILLAS.map(([campo, texto]) => (
        <label key={campo} className="opcion">
          <input
            type="checkbox" checked={!!opciones[campo]} onChange={(e) => poner(campo, e.target.checked)}
            disabled={campo === 'curvas' && !hayCurvas}
          />
          {texto}
        </label>
      ))}
      {!hayCurvas && <p className="ayuda">Para poner curvas de nivel, créalas en el paso Curvas.</p>}

      <button type="button" className="boton-principal" onClick={alDescargar} disabled={!plano || !!plano.error}>
        Descargar PDF
      </button>
      {plano && !plano.error && (
        <p className="ayuda">
          Escala 1:{plano.escala.toLocaleString('en-US')}: 1 cm del papel = {(plano.escala / 100).toLocaleString('es-CO')} m del terreno.
          Imprime al 100 % (sin "ajustar a la página") para que la escala sea exacta.
        </p>
      )}
    </>
  );
}
