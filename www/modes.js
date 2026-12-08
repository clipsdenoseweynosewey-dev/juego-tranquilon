/* Catálogo de modos de juego.
   Para activar un modo nuevo: pon available: true, añade sus reglas a MODE_RULES en game.js
   (build + tap) y, si hace falta, su tabla de tamaños. El récord de cada modo se guarda por separado.
   Un modo con available: false aparece desactivado con la etiqueta "Próximamente". */
window.PC_MODES = [
  { id: 'clasico',      label: 'Pares',        title: 'Encuentra los pares', desc: 'Toca dos cuadrados del mismo color antes de que se acabe el tiempo. Cada nivel tiene menos segundos.', available: true },
  { id: 'doscolores',   label: 'Dos colores',  title: 'Un solo color', desc: 'Cada toque cambia un cuadrado al otro color. Deja todos del mismo color antes de que se acabe el tiempo.', available: true },
  { id: 'reaccion',     label: 'Reacción',     title: 'Reacción', desc: 'Todos los cuadrados son verdes. El tiempo empieza a correr cuando aparece el primer rojo: tócalos lo más rápido que puedas. Si tocas uno verde pierdes 1,5 s.', available: true },
  { id: 'zen',          label: 'Zen',          title: 'Zen', desc: 'Sin tiempo, sin puntos y sin perder. Solo dos colores que se alternan con cada toque, con su sonido. Elige el sonido en los ajustes (engranaje) y relájate.', available: true }
];
