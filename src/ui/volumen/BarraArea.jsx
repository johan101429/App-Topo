// ─────────────────────────────────────────────────────────────
// ui/volumen/BarraArea.jsx
// Tarjeta flotante mientras se marca el área de corte y lleno:
// qué hacer, coordenadas del cursor y los botones Deshacer / Cerrar / Salir.
// Usa los mismos estilos que la "línea de comandos" del paso Dibujo.
// ─────────────────────────────────────────────────────────────
import { useEffect } from 'react';

const fmt = (x) => x.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function BarraArea({ marcar }) {
  const n = marcar.vertices.length;

  // Teclado (computador): Enter cierra, Escape sale, Retroceso quita la última esquina.
  useEffect(() => {
    function tecla(ev) {
      if (ev.target.closest?.('input, select, textarea')) return; // se está escribiendo en un campo
      if (ev.key === 'Escape') marcar.cancelar();
      else if (ev.key === 'Enter') marcar.cerrar();
      else if (ev.key === 'Backspace') { ev.preventDefault(); marcar.deshacerPunto(); }
    }
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [marcar]);

  const mensaje = n === 0
    ? 'Toca la primera esquina del área'
    : n < 3
      ? `Toca la siguiente esquina (${n} marcada${n > 1 ? 's' : ''})`
      : `${n} esquinas. Toca la primera esquina o "Cerrar área" para terminar`;

  return (
    <div className="dibujo">
      <div className="dibujo-comando">
        <div className="dibujo-mensaje">
          {mensaje}
          {marcar.referencia?.tipo === 'punto' && (
            <span className="dibujo-iman"> · Punto {marcar.referencia.info.p}</span>
          )}
        </div>
        {marcar.cursor && (
          <div className="dibujo-coord">E {fmt(marcar.cursor.e)} · N {fmt(marcar.cursor.n)}</div>
        )}
        {marcar.error && <div className="dibujo-error">{marcar.error}</div>}
        <div className="dibujo-acciones">
          <button type="button" className="principal" onClick={marcar.cerrar} disabled={n < 3}>Cerrar área</button>
          <button type="button" onClick={marcar.deshacerPunto} disabled={n === 0}>Deshacer</button>
          <button type="button" onClick={marcar.cancelar}>Salir</button>
        </div>
      </div>
    </div>
  );
}
