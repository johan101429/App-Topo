// ─────────────────────────────────────────────────────────────
// core/dibujo/comandosEdicion.js
// Comandos que MODIFICAN el dibujo o agregan anotaciones:
//   BORRAR, DESPLAZAR, COPIAR, RECORTAR, EQUIDISTANCIA, TEXTO, COTA
//
// Funcionan igual que los de dibujo (ver comandos.js): una "máquina
// de estados" con fases. Por ejemplo DESPLAZAR:
//   seleccionar (tocar objetos, Enter) → base (un punto) → destino (otro punto)
//
// `ctx` trae lo que el comando necesita saber del dibujo:
//   { entidades, capa, alturaTexto }
// El evento 'punto' trae, además del punto imantado, el punto
// "crudo" (sin imán) y la tolerancia en metros para tocar objetos.
// ─────────────────────────────────────────────────────────────
import { crearTexto, crearCota, clonar } from './entidades.js';
import { trasladar, entidadEn, recortar, equidistancia } from './edicion.js';
import { interpretarCoordenada } from './coordenadas.js';
import { angulo, distancia } from './geometria.js';
import { anguloLegible } from './acotar.js';

export const COMANDOS_EDICION = ['borrar', 'mover', 'copiar', 'recortar', 'equidistancia', 'texto', 'cota'];

export const NOMBRES_EDICION = {
  borrar: 'BORRAR', mover: 'DESPLAZAR', copiar: 'COPIAR', recortar: 'RECORTAR',
  equidistancia: 'EQUIDISTANCIA', texto: 'TEXTO', cota: 'COTA',
};

/** Fase con la que empieza cada comando. */
export function faseInicial(comando) {
  return {
    borrar: 'seleccionar', mover: 'seleccionar', copiar: 'seleccionar',
    recortar: 'objeto', equidistancia: 'distancia', texto: 'punto', cota: 'punto',
  }[comando];
}

/** ¿En esta fase se tocan OBJETOS (sin imán) en vez de puntos? */
export function pideObjeto(estado) {
  return estado.fase === 'seleccionar' || estado.fase === 'objeto';
}

/** ¿En esta fase se escribe texto libre (no coordenadas)? */
export function pideTextoLibre(estado) {
  return estado.comando === 'texto' && estado.fase === 'escribir';
}

export function mensajeEdicion(estado) {
  const { comando, fase, seleccion, puntos, distancia: d } = estado;
  const n = NOMBRES_EDICION[comando];
  if (fase === 'seleccionar') {
    const sigue = comando === 'borrar' ? 'borrar' : 'seguir';
    return `${n}: toca los objetos (${seleccion.length} elegidos) · Enter = ${sigue} · T = todos`;
  }
  if (fase === 'base') return `${n}: punto base`;
  if (fase === 'destino') return `${n}: punto de destino (o @dx,dy)` + (comando === 'copiar' ? ' · Enter = terminar' : '');
  if (comando === 'recortar') return `${n}: toca el pedazo que quieres quitar (los demás objetos cortan)`;
  if (comando === 'equidistancia') {
    if (fase === 'distancia') return `${n}: escribe la distancia en metros`;
    if (fase === 'objeto') return `${n} ${d} m: toca el objeto (o escribe otra distancia)`;
    return `${n} ${d} m: toca el lado hacia donde va la copia`;
  }
  if (comando === 'texto') {
    return fase === 'punto' ? `${n}: punto donde empieza el texto` : `${n}: escribe el texto y pulsa OK (o toca otro punto para girarlo)`;
  }
  if (comando === 'cota') {
    return ['COTA: primer punto a medir', 'COTA: segundo punto', 'COTA: ubica la línea de cota'][puntos.length];
  }
  return n;
}

/** Ayuda para la caja de texto según la fase. */
export function ayudaEntrada(estado) {
  if (pideTextoLibre(estado)) return 'Texto del rótulo';
  if (estado.comando === 'equidistancia' && estado.fase !== 'lado') return 'Distancia (m)';
  if (pideObjeto(estado)) return 'T = todos';
  return null;
}

function res(estado, extra = {}) {
  return { estado, nuevas: [], eliminar: [], error: null, ...extra };
}

const ultimo = (estado) => estado.puntos[estado.puntos.length - 1];

/** Aplica un evento a un comando de edición. */
export function procesarEdicion(estado, evento, ctx, fin) {
  const { comando, fase } = estado;
  const entidades = ctx.entidades ?? [];
  const objetoEn = (ev) => entidadEn(ev.crudo ?? ev.punto, entidades, ev.tolerancia ?? 0);

  // ── Elegir objetos (BORRAR, DESPLAZAR, COPIAR) ──
  function alternar(ent) {
    const sel = estado.seleccion.includes(ent.id)
      ? estado.seleccion.filter((id) => id !== ent.id)
      : [...estado.seleccion, ent.id];
    return res({ ...estado, seleccion: sel });
  }
  function terminarSeleccion() {
    if (estado.seleccion.length === 0) return fin();
    if (comando === 'borrar') return { ...fin(), eliminar: estado.seleccion };
    return res({ ...estado, fase: 'base' });
  }

  // ── Mover o copiar al punto de destino ──
  function aDestino(p) {
    const base = estado.puntos[0];
    const dx = p.x - base.x, dy = p.y - base.y;
    const elegidas = entidades.filter((e) => estado.seleccion.includes(e.id));
    if (comando === 'mover') {
      return { ...fin(), eliminar: estado.seleccion, nuevas: elegidas.map((e) => trasladar(e, dx, dy)) };
    }
    return res(estado, { nuevas: elegidas.map((e) => trasladar(clonar(e), dx, dy)) });
  }

  // Un punto (tocado o escrito) según la fase.
  function conPunto(p, ev) {
    if (fase === 'base') return res({ ...estado, fase: 'destino', puntos: [p] });
    if (fase === 'destino') return aDestino(p);
    if (comando === 'texto') {
      if (fase === 'punto') return res({ ...estado, fase: 'escribir', puntos: [p], angulo: 0 });
      // Segundo punto: da la dirección del renglón.
      if (distancia(estado.puntos[0], p) === 0) return res(estado);
      return res({ ...estado, angulo: anguloLegible(angulo(estado.puntos[0], p)) });
    }
    if (comando === 'cota') {
      if (estado.puntos.length < 2) return res({ ...estado, puntos: [...estado.puntos, p] });
      const [a, b] = estado.puntos;
      if (distancia(a, b) === 0) return res({ ...estado, puntos: [] }, { error: 'Los dos puntos son el mismo' });
      return res({ ...estado, puntos: [] }, { nuevas: [crearCota(a, b, p, ctx.alturaTexto ?? 1, ctx.capa)] });
    }
    if (comando === 'equidistancia' && fase === 'lado') {
      const ent = entidades.find((e) => e.id === estado.objetivo);
      if (!ent) return res({ ...estado, fase: 'objeto', objetivo: null });
      const r = equidistancia(ent, estado.distancia, ev?.crudo ?? p);
      if (r.error) return res(estado, { error: r.error });
      return res({ ...estado, fase: 'objeto', objetivo: null }, { nuevas: [r.nueva] });
    }
    return res(estado);
  }

  switch (evento.tipo) {
    case 'punto': {
      if (fase === 'seleccionar') {
        const ent = objetoEn(evento);
        return ent ? alternar(ent) : res(estado, { error: 'No hay ningún objeto ahí' });
      }
      if (fase === 'objeto') {
        const ent = objetoEn(evento);
        if (!ent) return res(estado, { error: 'No hay ningún objeto ahí' });
        if (comando === 'recortar') {
          const r = recortar(ent, evento.crudo ?? evento.punto, entidades);
          if (r.error) return res(estado, { error: r.error });
          return res(estado, { eliminar: [ent.id], nuevas: r.nuevas });
        }
        return res({ ...estado, fase: 'lado', objetivo: ent.id }); // equidistancia
      }
      if (fase === 'distancia') return res(estado, { error: 'Primero escribe la distancia' });
      return conPunto(evento.punto, evento);
    }

    case 'enter':
      if (fase === 'seleccionar') return terminarSeleccion();
      if (comando === 'texto' && fase === 'escribir') return res({ ...estado, fase: 'punto', puntos: [] });
      return fin();

    case 'cancelar':
      return fin();

    case 'deshacer': {
      // Retrocede un paso dentro del comando.
      if (fase === 'seleccionar') return res({ ...estado, seleccion: estado.seleccion.slice(0, -1) });
      if (fase === 'base') return res({ ...estado, fase: 'seleccionar' });
      if (fase === 'destino') return res({ ...estado, fase: 'base', puntos: [] });
      if (fase === 'lado') return res({ ...estado, fase: 'objeto', objetivo: null });
      if (fase === 'escribir') return res({ ...estado, fase: 'punto', puntos: [] });
      return res({ ...estado, puntos: estado.puntos.slice(0, -1) });
    }

    case 'texto': {
      const t = evento.texto.trim();
      if (pideTextoLibre(estado)) {
        if (t === '') return res({ ...estado, fase: 'punto', puntos: [] });
        return res({ ...estado, fase: 'punto', puntos: [] }, {
          nuevas: [crearTexto(estado.puntos[0], t, ctx.alturaTexto ?? 1, estado.angulo ?? 0, ctx.capa)],
        });
      }
      if (t === '') return procesarEdicion(estado, { tipo: 'enter' }, ctx, fin);
      if (fase === 'seleccionar' && t.toUpperCase() === 'T') {
        return res({ ...estado, seleccion: entidades.map((e) => e.id) });
      }
      if (comando === 'equidistancia' && fase !== 'lado') {
        const d = Number(t.replace(',', '.'));
        if (!(d > 0)) return res(estado, { error: 'Escribe una distancia mayor que cero (ej. 2.5)' });
        return res({ ...estado, distancia: d, fase: 'objeto' });
      }
      if (pideObjeto(estado)) return res(estado, { error: 'Toca un objeto en el plano' });
      const r = interpretarCoordenada(t, { ultimo: ultimo(estado), cursor: evento.cursor });
      if (r.error) return res(estado, { error: r.error });
      return conPunto(r.punto);
    }

    default:
      return res(estado);
  }
}

/** Vista previa mientras se mueve el cursor. */
export function previaEdicion(estado, cursor, { entidades = [], alturaTexto = 1 } = {}) {
  const { comando, fase, puntos } = estado;
  if (!cursor) return [];
  if (fase === 'destino') {
    const base = puntos[0];
    const dx = cursor.x - base.x, dy = cursor.y - base.y;
    return [
      { id: 'previa-base', tipo: 'linea', a: base, b: cursor },
      ...entidades.filter((e) => estado.seleccion.includes(e.id)).map((e) => ({ ...trasladar(e, dx, dy), id: 'previa-' + e.id })),
    ];
  }
  if (comando === 'cota' && puntos.length === 1) return [{ id: 'previa', tipo: 'linea', a: puntos[0], b: cursor }];
  if (comando === 'cota' && puntos.length === 2 && distancia(puntos[0], puntos[1]) > 0) {
    return [{ id: 'previa', tipo: 'cota', a: puntos[0], b: puntos[1], linea: cursor, altura: alturaTexto }];
  }
  if (comando === 'texto' && fase === 'escribir') return [{ id: 'previa', tipo: 'linea', a: puntos[0], b: cursor }];
  if (comando === 'equidistancia' && fase === 'lado') {
    const ent = entidades.find((e) => e.id === estado.objetivo);
    const r = ent ? equidistancia(ent, estado.distancia, cursor) : null;
    return r?.nueva ? [{ ...r.nueva, id: 'previa' }] : [];
  }
  return [];
}
