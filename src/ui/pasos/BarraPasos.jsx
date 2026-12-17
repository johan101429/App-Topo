// ─────────────────────────────────────────────────────────────
// ui/pasos/BarraPasos.jsx
// Pestañas de los pasos. En computador van arriba como "píldoras";
// en celular la misma lista se ve abajo como barra de navegación
// (el CSS decide cómo se ven; el componente es uno solo).
// ─────────────────────────────────────────────────────────────
import Icono from '../Icono.jsx';
import { PASOS } from './pasos.js';

export default function BarraPasos({ actual, alElegir, hechos }) {
  return (
    <nav className="pasos" aria-label="Pasos de trabajo">
      {PASOS.map((p, i) => {
        const hecho = hechos.includes(p.id) && p.id !== actual;
        return (
          <button
            key={p.id} type="button"
            className={'paso' + (p.listo ? '' : ' pendiente') + (hecho ? ' hecho' : '')}
            aria-current={p.id === actual ? 'step' : undefined}
            onClick={() => alElegir(p.id)}
          >
            <span className="paso-num">{hecho ? <Icono nombre="check" tam={14} /> : i + 1}</span>
            <Icono nombre={p.icono} tam={18} />
            <span className="paso-nombre">{p.nombre}</span>
            <span className="paso-corto">{p.corto}</span>
          </button>
        );
      })}
    </nav>
  );
}
