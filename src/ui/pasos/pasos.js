// ─────────────────────────────────────────────────────────────
// ui/pasos/pasos.js
// Los pasos (etapas) de trabajo de la app, en orden. La interfaz
// muestra una pestaña por paso y, al elegir uno, solo sus opciones.
// `listo: false` = todavía no está hecho (se muestra "Próximamente").
// Cuando termines un hito, cambia su paso a `listo: true` y crea su panel.
// ─────────────────────────────────────────────────────────────
export const PASOS = [
  {
    id: 'puntos', nombre: 'Puntos', corto: 'Puntos', icono: 'puntos', listo: true,
    explicacion: 'Abre el archivo de puntos del levantamiento (P, N, E, Z, D) y revísalos en 2D o 3D.',
  },
  {
    id: 'superficie', nombre: 'Superficie', corto: 'Superficie', icono: 'superficie', listo: true,
    explicacion: 'Une los puntos en triángulos (TIN) para formar el terreno. Las líneas del dibujo en 3D se apoyan sobre él.',
  },
  {
    id: 'curvas', nombre: 'Curvas de nivel', corto: 'Curvas', icono: 'curvas', listo: true,
    explicacion: 'Traza las curvas de nivel sobre la superficie cada cierto número de metros, con las mayores rotuladas.',
  },
  {
    id: 'corte', nombre: 'Corte y lleno', corto: 'Volumen', icono: 'corte', listo: true,
    explicacion: 'Calcula cuánta tierra hay que cortar o llenar para llegar a una cota de diseño.',
  },
  {
    id: 'dibujo', nombre: 'Dibujo', corto: 'Dibujo', icono: 'polilinea', listo: true,
    explicacion: 'Dibuja, edita y anota (textos y cotas) sobre el levantamiento, con imán a los puntos.',
  },
  {
    id: 'planos', nombre: 'Planos', corto: 'Planos', icono: 'plano', listo: true,
    explicacion: 'Arma el plano para imprimir: papel, escala, rótulo, norte y cuadrícula. Se descarga en PDF.',
  },
];

export const buscarPaso = (id) => PASOS.find((p) => p.id === id);
