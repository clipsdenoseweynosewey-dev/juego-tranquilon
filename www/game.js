/* CONTEXTO PARA IAs: antes de editar, lee ../CONTEXTO_IA.md (estructura, reglas de los modos, trampas conocidas) y apunta tus cambios en su registro. */
(function () {
  'use strict';

  var COLORS = [
    { n: 'rojo',     c: '#E5484D', clip: 'circle' },
    { n: 'naranja',  c: '#F76B15', clip: 'polygon(50% 5%,95% 90%,5% 90%)' },
    { n: 'amarillo', c: '#E5C100', clip: 'polygon(50% 0,100% 50%,50% 100%,0 50%)' },
    { n: 'verde',    c: '#30A46C', clip: 'polygon(25% 5%,75% 5%,100% 50%,75% 95%,25% 95%,0 50%)' },
    { n: 'azul',     c: '#0090FF', clip: 'polygon(35% 0,65% 0,65% 35%,100% 35%,100% 65%,65% 65%,65% 100%,35% 100%,35% 65%,0 65%,0 35%,35% 35%)' },
    { n: 'violeta',  c: '#8E4EC6', clip: 'inset(0 round 12%)' },
    { n: 'rosa',     c: '#D6409F', clip: 'polygon(50% 0,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%)' },
    { n: 'turquesa', c: '#12A594', clip: 'polygon(50% 0,100% 38%,82% 100%,18% 100%,0 38%)' },
    { n: 'lima',     c: '#A3D34B', clip: 'polygon(30% 0,70% 0,100% 30%,100% 70%,70% 100%,30% 100%,0 70%,0 30%)' },
    { n: 'marrón',   c: '#9A6B3F', clip: 'polygon(0 0,100% 0,50% 100%)' },
    { n: 'gris',     c: '#7C8794', clip: 'polygon(0 20%,100% 20%,100% 80%,0 80%)' },
    { n: 'índigo',   c: '#3E4FCF', clip: 'polygon(50% 0,100% 100%,50% 75%,0 100%)' }
  ];
  /* columnas x filas, colores distintos, segundos iniciales, segundos que se pierden por nivel, separación en px,
     multiplicador de recompensas (monedas y diamantes): Fácil ×1 · Normal ×1,5 (+50 %) · Extremo ×2 (+100 %).
     Importante: cols*rows debe ser múltiplo de 2*colors para que todo color tenga un número par de cuadrados. */
  var DIFFS = {
    facil:   { label: 'Fácil',   cols: 4, rows: 4, colors: 8,  base: 30, step: 2, gap: 10, reward: 1 },
    normal:  { label: 'Normal',  cols: 6, rows: 4, colors: 12, base: 40, step: 3, gap: 8,  reward: 1.5 },
    extremo: { label: 'Extremo', cols: 8, rows: 6, colors: 12, base: 60, step: 4, gap: 6,  reward: 2 }
  };
  var COINS_EVERY = 5, COINS_REWARD = 20, GEMS_FROM_LEVEL = 100, PAIR_POINTS = 100, LEVEL_POINTS = 100, SECOND_BONUS = 10, LEVEL_PAUSE_MS = 1100, TIMEUP_MS = 2000;
  var INTRO_TEXT = 'Toca dos cuadrados del mismo color antes de que se acabe el tiempo. Cada nivel tiene menos segundos.';
  var PREFIX = 'pares-de-color-';
  var STORE_KEY = PREFIX + 'record', MIN_KEY = PREFIX + 'minimo', DIFF_KEY = PREFIX + 'dificultad', MODE_KEY = PREFIX + 'modo';
  var SOUND_KEY = PREFIX + 'sonido', ONLY_KEY = PREFIX + 'solo-par', VOL_KEY = PREFIX + 'volumen';
  var ZEN_SLOW_KEY = PREFIX + 'zen-lento';
  var TWO_SOUND_KEY = PREFIX + 'dos-sonido';   /* '0' = sin sonido de toque en Dos colores; por defecto suena */
  var twoSound = true;
  /* Opción «Al equivocarte» (solo Pares y Dos colores): 'ninguna' | 'tiempo' (−2 s por error, ×1,2 recompensas) | 'instakill' (pierdes al primer error, ×1,5) */
  var ERR_KEY = PREFIX + 'penalizacion', ERR_PENALTY_MS = 2000, ERR_BONUS = { ninguna: 1, tiempo: 1.2, instakill: 1.5 };
  var errMode = 'ninguna', syncErrRadiosFn = null;
  /* Por cada segundo que el «Tiempo mínimo» elegido esté por debajo de MIN_REF_S, cada recompensa de monedas suma MIN_BONUS_COINS más. */
  var MIN_REF_S = 8, MIN_BONUS_COINS = 2;
  var ERR_REACT_KEY = PREFIX + 'penalizacion-reaccion', errModeReact = 'ninguna';   /* Reacción: 'ninguna' (−1,5 s por error, como siempre) | 'instakill' */
  /* Modo instantáneo (todos los modos menos Zen): sin pausa entre niveles ni aviso de «Tiempo límite»; en Reacción, los rojos salen sin espera. */
  var INSTANT_KEY = PREFIX + 'instantaneo', instant = false;
  /* Reacción + instantáneo: opciones para quitar el sonido de nivel completo y el de toque. Solo valen con ambos activos. */
  var REACT_NOLEVEL_KEY = PREFIX + 'react-sin-nivel', REACT_NOCLICK_KEY = PREFIX + 'react-sin-toque', reactNoLevel = false, reactNoClick = false;
  var LEVELS_KEY = PREFIX + 'niveles-total', BADGE_SEEN_KEY = PREFIX + 'insignias-vistas';   /* niveles completados en total / total en la última entrega de insignias */
  var REC_KEY = PREFIX + 'sonido-record', FAIL_KEY = PREFIX + 'sonido-perder';
  var HALF_KEY = PREFIX + 'sonido-mitad', FLOOR_KEY = PREFIX + 'sonido-minimo';

  var $ = function (id) { return document.getElementById(id); };
  var board = $('board'), wrap = $('board-wrap'), overlay = $('overlay'), setup = $('setup'), fillEl = $('fill'), timeEl = $('time'), statusEl = $('status');
  var minInput = $('min-time'), minOut = $('min-out'), contBtn = $('continue'), backBtn = $('back'), pauseBtn = $('pause');

  /* ---------- almacenamiento seguro ---------- */
  /* Si localStorage no está disponible (modo privado, WebView restringida) se guarda en memoria durante la sesión,
     para que monedas, récords y ajustes sigan funcionando en vez de quedarse siempre en 0. */
  var mem = {};
  function store(key, value) {
    mem[key] = String(value);
    try { localStorage.setItem(key, String(value)); } catch (e) {}
  }
  function load(key) {
    try { var v = localStorage.getItem(key); if (v !== null) return v; } catch (e) {}
    return Object.prototype.hasOwnProperty.call(mem, key) ? mem[key] : null;
  }

  /* ---------- estado ---------- */
  var MODES = window.PC_MODES || [{ id: 'clasico', label: 'Pares', title: 'Encuentra los pares', desc: INTRO_TEXT, available: true }];
  var diffKey = 'facil', cfg = DIFFS.facil, minTime = 8, modeKey = 'clasico';
  function modeById(id) { for (var i = 0; i < MODES.length; i++) if (MODES[i].id === id) return MODES[i]; return null; }
  /* state: idle | playing | paused | between | timeup | over */
  var state = 'idle', level = 1, score = 0, best = 0, bestAtStart = 0;
  var total = cfg.base, deadline = 0, remaining = cfg.base, left = 0, selected = null, raf = 0, levelTimer = 0, timeupTimer = 0;

  var savedDiff = load(DIFF_KEY);
  if (savedDiff && DIFFS[savedDiff]) diffKey = savedDiff;
  cfg = DIFFS[diffKey];
  var savedMode = modeById(load(MODE_KEY));
  if (savedMode && savedMode.available) modeKey = savedMode.id;

  /* Tiempo mínimo por nivel: de 3 a 30 s; en Reacción se puede bajar hasta 1 s. Cada uno guarda su propio valor
     (Reacción usa la clave 'minimo-reaccion') para que bajar a 1 s no afecte a los demás modos. */
  function minKey() { return modeKey === 'reaccion' ? MIN_KEY + '-reaccion' : MIN_KEY; }
  function minFloor() { return modeKey === 'reaccion' ? 1 : 3; }
  function loadMin() {
    var v = parseInt(load(minKey()), 10);
    minTime = (v >= minFloor() && v <= 30) ? v : 8;
  }
  function syncMinSlider() {
    minInput.min = minFloor();
    minInput.value = minTime;
    minOut.textContent = minTime + ' s';
  }
  loadMin();

  /* El récord del modo clásico conserva las claves originales; los demás modos guardan el suyo aparte. */
  function bestKey() {
    var k = diffKey === 'facil' ? STORE_KEY : STORE_KEY + '-' + diffKey;
    return modeKey === 'clasico' ? k : k + '-' + modeKey;
  }

  /* Modo Zen: sin tiempo, puntos, niveles ni récord. Solo se tocan cuadrados y suena el sonido de toque. */
  function isZen() { return modeKey === 'zen'; }

  /* Modo de error activo: solo cuenta en Pares y Dos colores (Reacción ya tiene su propia penalización). */
  function instantOn() { return instant && !isZen(); }
  function reactOptsOn() { return modeKey === 'reaccion' && instantOn(); }
  function errActive() {
    if (modeKey === 'clasico' || modeKey === 'doscolores') return errMode;
    return modeKey === 'reaccion' ? errModeReact : 'ninguna';
  }
  function errCurrentSaved() { return modeKey === 'reaccion' ? errModeReact : errMode; }
  /* Se llama cada vez que el jugador se equivoca. */
  function applyMistake() {
    var e = errActive();
    if (e === 'instakill') { gameOver('error'); return; }
    if (e !== 'tiempo') return;
    deadline -= ERR_PENALTY_MS;
    remaining = (deadline - performance.now()) / 1000;
    showTime(remaining);
    if (remaining <= 0) gameOver();
  }

  /* Barra superior: botones visibles según el estado. */
  function setState(s) {
    state = s;
    var inGame = s === 'playing' || s === 'paused' || s === 'between';
    pauseBtn.hidden = !inGame || isZen();   /* en Zen no hay tiempo que pausar */
    pauseBtn.disabled = s === 'between';
    pauseBtn.textContent = s === 'paused' ? 'Reanudar' : 'Pausa';
    backBtn.hidden = !inGame;
    $('title').hidden = s !== 'idle';
    overlay.classList.toggle('paused', s === 'paused');   /* en pausa el tablero no se puede mirar */
  }
  function loadBest() { best = parseInt(load(bestKey()), 10) || 0; }
  function levelTime(l) { return Math.max(minTime, cfg.base - cfg.step * (l - 1)); }

  function showStats() {
    $('score').textContent = score;
    $('best').textContent = best;
    $('best-label').textContent = 'Récord';
    $('level').textContent = level;
  }

  function addScore(n) {
    score += n;
    if (score > best) { best = score; store(bestKey(), best); }
    showStats();
  }

  function showTime(sec) {
    var s = Math.max(0, sec);
    timeEl.textContent = s.toFixed(1) + ' s';
    fillEl.style.transform = 'scaleX(' + Math.min(1, s / total) + ')';
    var low = s / total < 0.25;
    fillEl.classList.toggle('low', low);
    timeEl.classList.toggle('low', low);
  }

  function minBonusCoins() { return Math.max(0, MIN_REF_S - minTime) * MIN_BONUS_COINS; }
  function updateHint() {
    minInput.parentNode.hidden = isZen();   /* en Zen no hay tiempo, así que no se muestra el ajuste */
    if (isZen()) return;
    $('hint').textContent = 'El tiempo baja ' + cfg.step + ' s por nivel, desde ' + cfg.base + ' s, hasta llegar a este mínimo.' +
      ' Por cada segundo por debajo de ' + MIN_REF_S + ' s ganas +' + MIN_BONUS_COINS + ' monedas en cada recompensa' + (minTime < MIN_REF_S ? ' (ahora +' + minBonusCoins() + ').' : '.');
  }

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ---------- audio ---------- */
  var soundId = 'toque/madera', onlyMatch = false, volume = 1;
  var recordSoundId = '', failSoundId = '', halfSoundId = '', floorSoundId = '';
  var ctx = null, buffers = {}, loading = {}, current = null;

  function getCtx() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) { try { ctx = new AC(); } catch (e) { ctx = null; } }
    }
    return ctx;
  }
  function resumeCtx() {
    var c = getCtx();
    if (c && c.state !== 'running') { try { var p = c.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
  }
  /* Los navegadores y las WebViews solo dejan arrancar el audio tras un gesto del usuario. */
  ['pointerdown', 'touchend', 'keydown'].forEach(function (ev) {
    document.addEventListener(ev, resumeCtx, { passive: true });
  });

  function loadSound(id) {
    if (!id || loading[id]) return loading[id];
    var c = getCtx();
    if (!c) { buffers[id] = 'fallback'; return null; }
    loading[id] = fetch('sonidos/' + id + '.mp3')
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer(); })
      .then(function (data) {
        return new Promise(function (ok, fail) {
          var p = c.decodeAudioData(data, ok, fail);
          if (p && p.catch) p.catch(fail);
        });
      })
      .then(function (buf) { buffers[id] = buf; })
      .catch(function () { buffers[id] = 'fallback'; });
    return loading[id];
  }

  function stopCurrent() {
    if (current) { try { current.stop(); } catch (e) {} current = null; }
  }

  function playSound(id) {
    if (typeof id !== 'string') id = soundId;
    if (!id) return;
    var buf = buffers[id];
    stopCurrent();
    if (buf && buf !== 'fallback' && getCtx()) {
      resumeCtx();
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var gain = ctx.createGain();
      gain.gain.value = volume;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.onended = function () { if (current === src) current = null; };
      src.start(0);
      current = src;
    } else if (buf === 'fallback') {
      try {
        var a = new Audio('sonidos/' + id + '.mp3');
        a.volume = volume;
        var pr = a.play();
        if (pr && pr.catch) pr.catch(function () {});
      } catch (e) {}
    } else {
      /* Aún no cargó: se carga y suena en cuanto esté lista, para no perder el primer toque. */
      var ld = loadSound(id);
      if (ld) ld.then(function () { if (buffers[id] && buffers[id] !== 'fallback' && state !== 'idle') playSound(id); });
    }
  }

  /* ---------- tablero ---------- */
  /* ---------- tablero (común) ---------- */
  function setGlyph(g, c) {
    g.style.borderRadius = ''; g.style.clipPath = '';
    if (c.clip === 'circle') { g.style.borderRadius = '50%'; } else { g.style.clipPath = c.clip; }
  }
  /* En Fácil y Normal el verde se ve beige (BEIGE), salvo en Reacción; en Extremo se queda como está. Solo cambia lo que se ve:
     la lógica sigue usando el nombre 'verde' (dataset.color). */
  var BEIGE = '#E8D3A9';
  function beigeOn() { return (cfg === DIFFS.facil || cfg === DIFFS.normal) && modeKey !== 'reaccion'; }   /* Reacción conserva el verde */
  function tileHex(c) { return c.n === 'verde' && beigeOn() ? BEIGE : c.c; }
  function paintTile(b, c) {
    b.style.setProperty('--tc', tileHex(c));
    b.dataset.color = c.n;
    b.setAttribute('aria-label', 'Cuadrado ' + (c.n === 'verde' && beigeOn() ? 'beige' : c.n));
    setGlyph(b.firstChild, c);
    applySkin(b, c);
  }
  /* Skin equipada (ver «skins personalizadas»): si hay, el cuadrado muestra la imagen de su color en vez del color y la forma. */
  var skinImgs = null;
  function colorByName(n) { for (var i = 0; i < COLORS.length; i++) if (COLORS[i].n === n) return COLORS[i]; return null; }
  function applySkin(b, c) {
    var img = skinImgs ? skinImgs[COLORS.indexOf(c)] : '';
    b.style.backgroundImage = img ? 'url("' + img + '")' : '';
    b.classList.toggle('skinned', !!img);
  }
  function makeTile(c) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'tile';
    b.setAttribute('aria-pressed', 'false');
    b.appendChild(document.createElement('span')).className = 'glyph';
    paintTile(b, c);
    return b;
  }
  function layoutFixed(cols, rows, gap) {
    board.className = 'board';
    board.dataset.diff = diffKey;   /* el CSS quita las figuras solo en Extremo */
    board.style.backgroundColor = '';   /* el fondo tintado de Zen no debe pasar a otros modos */
    wrap.style.width = '';
    wrap.style.setProperty('--ar', cols / rows);   /* el CSS limita el ancho para que el tablero quepa en la altura de la pantalla */
    board.style.gridTemplateColumns = 'repeat(' + cols + ', 1fr)';
    board.style.gridTemplateRows = 'repeat(' + rows + ', 1fr)';
    board.style.aspectRatio = cols + ' / ' + rows;
    board.style.gap = gap + 'px';
  }
  /* Tablero de tamaño libre: casillas cuadradas de ~96 px como máximo, centrado. */
  function layoutFree(cols, rows, gap) {
    board.className = 'board free';
    board.dataset.diff = diffKey;
    board.style.backgroundColor = '';
    wrap.style.width = 'min(100%, ' + (cols * 96 + (cols - 1) * gap + 26) + 'px, calc(var(--avail) * ' + (cols / rows) + '))';
    board.style.gridTemplateColumns = 'repeat(' + cols + ', 1fr)';
    board.style.gridTemplateRows = '';
    board.style.aspectRatio = 'auto';
    board.style.gap = gap + 'px';
  }

  /* ---------- modo Pares ---------- */
  function buildPairsBoard() {
    board.textContent = '';
    selected = null;
    layoutFixed(cfg.cols, cfg.rows, cfg.gap);
    var n = cfg.cols * cfg.rows;
    var colors = COLORS.slice(0, cfg.colors);
    var copies = n / colors.length;
    var deck = [];
    colors.forEach(function (c) { for (var i = 0; i < copies; i++) deck.push(c); });
    shuffle(deck);
    var frag = document.createDocumentFragment();
    deck.forEach(function (c) { frag.appendChild(makeTile(c)); });
    board.appendChild(frag);
    left = n / 2;
    statusEl.textContent = cfg.label + ' · pares restantes: ' + left;
  }

  function onPairsTile(tile) {
    if (tile.classList.contains('gone')) return;
    if (!onlyMatch) playSound();
    if (tile === selected) { clearSelection(); return; }
    if (!selected) { selected = tile; tile.classList.add('sel'); tile.setAttribute('aria-pressed', 'true'); return; }

    var first = selected;
    clearSelection();
    if (first.dataset.color === tile.dataset.color) {
      first.classList.add('gone');
      tile.classList.add('gone');
      first.disabled = true; tile.disabled = true;
      left -= 1;
      if (onlyMatch) playSound();
      addScore(PAIR_POINTS);
      statusEl.textContent = left > 0 ? cfg.label + ' · pares restantes: ' + left : '';
      if (left === 0) levelClear();
    } else {
      if (navigator.vibrate) { try { navigator.vibrate(30); } catch (e) {} }
      [first, tile].forEach(function (t) {
        t.classList.remove('wrong');
        void t.offsetWidth;
        t.classList.add('wrong');
      });
      applyMistake();
    }
  }

  /* ---------- modo Dos colores ---------- */
  /* Tamaños posibles por dificultad (columnas x filas). Al subir de nivel se desbloquean los más grandes. */
  var TWO_SIZES = {
    facil:   [[2, 2], [3, 2], [2, 3], [3, 3], [4, 3], [3, 4], [4, 4]],
    normal:  [[3, 3], [4, 3], [4, 4], [5, 4], [6, 4]],
    extremo: [[4, 4], [5, 4], [6, 4], [6, 5], [7, 5], [8, 6]]
  };
  var twoColors = [], twoTaps = 0, twoSoundTaps = [], twoNeeded = 0;

  function twoCounts() {
    var a = 0, n = board.children.length;
    for (var i = 0; i < n; i++) if (board.children[i].dataset.color === twoColors[0].n) a++;
    return [a, n - a];
  }
  function twoStatus() {
    var c = twoCounts();
    statusEl.textContent = cfg.label + ' · toques mínimos: ' + Math.min(c[0], c[1]);
  }

  function buildTwoBoard() {
    board.textContent = '';
    selected = null;
    var sizes = TWO_SIZES[diffKey];
    var pool = sizes.slice(0, Math.min(sizes.length, level + 1));
    var dim = pool[Math.floor(Math.random() * pool.length)];
    var cols = dim[0], rows = dim[1], n = cols * rows;
    layoutFree(cols, rows, cfg.gap);
    twoColors = shuffle(COLORS.slice()).slice(0, 2);
    var picks, ones;
    do {
      picks = []; ones = 0;
      for (var i = 0; i < n; i++) { var v = Math.random() < 0.5 ? 1 : 0; ones += v; picks.push(v); }
    } while (ones === 0 || ones === n);   /* nunca empieza ya resuelto */
    var frag = document.createDocumentFragment();
    picks.forEach(function (v) { frag.appendChild(makeTile(twoColors[v])); });
    board.appendChild(frag);
    planTwoSounds();
    twoStatus();
  }

  /* El sonido de toque no suena en todos los toques: solo en cada tercer cuadrado.
     Si al final sobran 2 por presionar, suena en el primero de ellos; si sobra 1, suena en ese.
     Ej.: 2 toques → suena el 1.º · 3 → el 3.º · 4 → 3.º y 4.º · 5 → 3.º y 4.º · 7 → 3.º, 6.º y 7.º */
  function planTwoSounds() {
    var c = twoCounts();
    twoNeeded = Math.min(c[0], c[1]);
    twoTaps = 0;
    twoSoundTaps = [];
    var groups = Math.floor(twoNeeded / 3), rest = twoNeeded % 3;
    for (var k = 1; k <= groups; k++) twoSoundTaps.push(k * 3);
    if (rest > 0) twoSoundTaps.push(groups * 3 + 1);
  }
  function twoSoundDue(n) {
    if (n <= twoNeeded) return twoSoundTaps.indexOf(n) >= 0;
    return (n - twoNeeded) % 3 === 0;   /* toques extra por errores: se sigue cada tres */
  }

  function onTwoTile(tile) {
    twoTaps += 1;
    if (twoSound && twoSoundDue(twoTaps)) playSound();   /* twoSound: casilla «Sonido de toque» del menú */
    /* Error = tocar otra vez un bloque que ya habías tocado en este nivel (el bloque sí cambia de color). */
    var repeated = tile.dataset.tapped === '1';
    tile.dataset.tapped = '1';
    paintTile(tile, tile.dataset.color === twoColors[0].n ? twoColors[1] : twoColors[0]);
    if (repeated) {
      applyMistake();
      if (state !== 'playing') return;   /* «Un error» o se acabó el tiempo por la penalización */
    }
    var c = twoCounts();
    if (c[0] === 0 || c[1] === 0) {
      addScore(LEVEL_POINTS);
      levelClear();
    } else {
      twoStatus();
    }
  }

  /* ---------- modo Reacción ---------- */
  /* Todos los cuadrados son verdes; en un momento al azar N de ellos cambian a rojo y hay que tocarlos todos
     lo más rápido posible. La cuenta regresiva NO corre mientras se espera: empieza justo cuando aparece el primer rojo.
     Tocar un verde (o adelantarse antes del cambio) resta tiempo. */
  var REACT_COUNT = { facil: 1, normal: 3, extremo: 5 };
  var REACT_PENALTY_MS = 1500, REACT_TAP_POINTS = 50, REACT_MAX_BONUS = 100, REACT_BONUS_WINDOW_MS = 2000;
  var GREEN = null, RED = null;
  COLORS.forEach(function (c) { if (c.n === 'verde') GREEN = c; if (c.n === 'rojo') RED = c; });
  var reactShown = false, reactWait = 0, reactLast = 0, reactDebt = 0, reactLeft = 0, reactRevealRem = 0, reactPenalty = 0, levelNote = '';

  function buildReactBoard() {
    board.textContent = '';
    selected = null;
    layoutFixed(cfg.cols, cfg.rows, cfg.gap);
    var frag = document.createDocumentFragment();
    for (var i = 0; i < cfg.cols * cfg.rows; i++) frag.appendChild(makeTile(GREEN));
    board.appendChild(frag);
    /* El primer rojo aparece entre 0,8 y 2,2 s después de empezar. Esa espera no gasta tiempo del nivel. */
    reactShown = false;
    reactWait = instantOn() ? 0 : 0.8 + Math.random() * 1.4;   /* modo instantáneo: sin espera */
    reactLast = performance.now();
    reactDebt = 0;
    reactLeft = REACT_COUNT[diffKey];
    reactPenalty = 0;
    statusEl.textContent = 'Espera… toca el rojo en cuanto aparezca';
  }

  function revealReds(rem) {
    reactShown = true;
    reactRevealRem = rem;
    reactPenalty = 0;
    var tiles = shuffle(Array.prototype.slice.call(board.children));
    for (var i = 0; i < reactLeft; i++) paintTile(tiles[i], RED);
    statusEl.textContent = reactLeft === 1 ? '¡Ahora!' : '¡Ahora! Rojos restantes: ' + reactLeft;
  }

  /* Se ejecuta en cada fotograma ANTES de calcular el tiempo restante. Mientras se espera, mantiene el reloj
     detenido (la fecha límite se va corriendo); la pausa detiene también la espera porque no hay fotogramas. */
  function tickReact() {
    if (reactShown) return;
    var now = performance.now();
    reactWait -= Math.min(now - reactLast, 50) / 1000;   /* tope: si hubo una pausa larga no se descuenta de golpe */
    reactLast = now;
    deadline = now + total * 1000 - reactDebt;           /* reactDebt: castigos por adelantarse */
    if (reactWait <= 0) revealReds((deadline - now) / 1000);
  }

  function reactPenaltyHit(tile) {
    if (errActive() === 'instakill') { gameOver('error'); return; }   /* «Un error»: sin castigo de tiempo, se acaba */
    deadline -= REACT_PENALTY_MS;
    if (reactShown) reactPenalty += REACT_PENALTY_MS; else reactDebt += REACT_PENALTY_MS;   /* adelantarse: se descuenta ya, aunque el reloj no corra */
    remaining = (deadline - performance.now()) / 1000;
    showTime(remaining);
    if (navigator.vibrate) { try { navigator.vibrate(40); } catch (e) {} }
    tile.classList.remove('wrong');
    void tile.offsetWidth;
    tile.classList.add('wrong');
    if (remaining <= 0) gameOver();
  }

  function onReactTile(tile) {
    if (tile.classList.contains('gone')) return;
    if (!reactShown || tile.dataset.color !== RED.n) { reactPenaltyHit(tile); return; }
    if (!(reactOptsOn() && reactNoClick)) playSound();   /* «Quitar sonido de toque» */
    tile.classList.add('gone');
    tile.disabled = true;
    reactLeft -= 1;
    addScore(REACT_TAP_POINTS);
    if (reactLeft > 0) { statusEl.textContent = 'Rojos restantes: ' + reactLeft; return; }
    var fresh = (deadline - performance.now()) / 1000;
    remaining = Math.max(0, fresh);
    var ms = Math.max(0, Math.round((reactRevealRem - fresh) * 1000 - reactPenalty));
    var bonus = Math.max(0, Math.round(REACT_MAX_BONUS * (REACT_BONUS_WINDOW_MS - ms) / REACT_BONUS_WINDOW_MS));
    levelNote = 'Reacción: ' + ms + ' ms' + (bonus ? ' (+' + bonus + ' por rapidez).' : '.');
    addScore(LEVEL_POINTS + bonus);
    levelClear();
  }

  /* ---------- modo Zen ---------- */
  /* Dos colores al azar en tablero de ajedrez; cada toque cambia ese cuadrado al otro color y suena el sonido de toque
     elegido (en TODOS los toques). No hay tiempo, puntos, niveles, récord ni fin de partida: se sale con «Menú». */
  /* Opción «Cambio lento» (ZEN_SLOW_KEY): al tocar, el cuadrado se desvanece (ZEN_FADE_MS), cambia y reaparece, y el fondo
     del tablero se tiñe despacio del color del último toque. Con «reducir movimiento» del sistema se comporta como el normal. */
  var zenColors = [], zenSlow = false, ZEN_FADE_MS = 900;
  function zenIsSlow() { return zenSlow && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function buildZenBoard() {
    board.textContent = '';
    selected = null;
    layoutFixed(cfg.cols, cfg.rows, cfg.gap);
    board.classList.toggle('zen-slow', zenIsSlow());
    zenColors = shuffle(COLORS.slice()).slice(0, 2);
    var frag = document.createDocumentFragment();
    for (var r = 0; r < cfg.rows; r++) for (var c = 0; c < cfg.cols; c++) frag.appendChild(makeTile(zenColors[(r + c) % 2]));
    board.appendChild(frag);
    statusEl.textContent = 'Zen · sin tiempo ni puntos. Toca y disfruta.';
  }
  function onZenTile(tile) {
    playSound();
    /* tile._zen = hacia qué color va el cuadrado (0 o 1); así varios toques seguidos durante el desvanecido siguen alternando bien */
    var cur = tile._zen === undefined ? (tile.dataset.color === zenColors[0].n ? 0 : 1) : tile._zen;
    var next = 1 - cur;
    tile._zen = next;
    if (!zenIsSlow()) {
      paintTile(tile, zenColors[next]);
      tile.classList.remove('zen-pop');
      void tile.offsetWidth;
      tile.classList.add('zen-pop');
      return;
    }
    board.style.backgroundColor = tileHex(zenColors[next]) + '40';   /* ~25 % de opacidad: tinte suave */
    tile.classList.add('zen-fade');
    clearTimeout(tile._zenT);
    tile._zenT = setTimeout(function () {
      paintTile(tile, zenColors[next]);
      tile.classList.remove('zen-fade');
    }, ZEN_FADE_MS);
  }

  /* ---------- reglas por modo ---------- */
  /* Para añadir un modo: define build() (arma el tablero del nivel actual) y tap(tile) (reacciona al toque;
     al completar el nivel llama a levelClear()). El tiempo, la pausa, los récords y "¡Tiempo límite!" son comunes. */
  var MODE_RULES = {
    clasico: {
      build: buildPairsBoard, tap: onPairsTile,
      diffText: { facil: '16 cuadrados', normal: '24 cuadrados', extremo: '48 cuadrados' }
    },
    doscolores: {
      build: buildTwoBoard, tap: onTwoTile,
      diffText: { facil: 'hasta 16', normal: 'hasta 24', extremo: 'hasta 48' }
    },
    reaccion: {
      build: buildReactBoard, tap: onReactTile, tick: tickReact,
      diffText: { facil: '16 · 1 rojo', normal: '24 · 3 rojos', extremo: '48 · 5 rojos' }
    },
    zen: {
      build: buildZenBoard, tap: onZenTile,
      diffText: { facil: '16 cuadrados', normal: '24 cuadrados', extremo: '48 cuadrados' }
    }
  };
  function rules() { return MODE_RULES[modeKey] || MODE_RULES.clasico; }
  function buildBoard() { rules().build(); }

  function clearSelection() {
    if (selected) { selected.classList.remove('sel'); selected.setAttribute('aria-pressed', 'false'); selected = null; }
  }

  /* ---------- flujo del juego ---------- */
  function startClock() {
    deadline = performance.now() + remaining * 1000;
    setState('playing');
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
  }

  function beginLevel() {
    levelNote = '';
    if (isZen()) {   /* Zen: sin reloj ni niveles; el tablero queda listo para tocar */
      cancelAnimationFrame(raf);
      buildBoard();
      setState('playing');
      return;
    }
    total = levelTime(level);
    remaining = total;
    buildBoard();
    showStats();
    showTime(total);
    /* Primer nivel en el que el tiempo toca el mínimo elegido: aviso de 2 s con todo detenido. */
    var atFloor = level > 1 && total <= minTime && levelTime(level - 1) > minTime;
    if (atFloor) announceLimit(); else runLevel();
  }

  function runLevel() {
    startClock();
    if (document.hidden) pauseGame();
  }

  var countTimer = 0, LIMIT_COUNT_S = 3;   /* segundos de la cuenta regresiva del aviso en modo instantáneo */
  function announceLimit() {
    setState('timeup');
    stopCurrent();
    $('ov-title').textContent = '¡Tiempo límite!';
    $('ov-text').textContent = 'Desde ahora cada nivel dura ' + total + ' s.';
    overlay.classList.add('timeup');
    contBtn.hidden = true;
    overlay.hidden = false;
    clearTimeout(timeupTimer);
    clearInterval(countTimer);
    /* Modo instantáneo: el juego se detiene con una cuenta regresiva hasta que el aviso desaparece. */
    var count = instantOn(), n = LIMIT_COUNT_S, countEl = $('ov-count');
    countEl.hidden = !count;
    if (count) {
      countEl.textContent = n;
      countTimer = setInterval(function () { n -= 1; if (n > 0) countEl.textContent = n; }, 1000);
    }
    timeupTimer = setTimeout(function () {
      clearInterval(countTimer);
      countEl.hidden = true;
      if (state !== 'timeup') return;
      overlay.classList.remove('timeup');
      overlay.hidden = true;
      runLevel();
    }, count ? LIMIT_COUNT_S * 1000 : TIMEUP_MS);
  }

  function frame() {
    if (state !== 'playing') return;
    var r = rules();
    if (r.tick) r.tick();
    remaining = (deadline - performance.now()) / 1000;
    showTime(remaining);
    if (remaining <= 0) { gameOver(); return; }
    raf = requestAnimationFrame(frame);
  }

  function startGame() {
    resumeCtx();
    score = 0; level = 1; bestAtStart = best;
    overlay.hidden = true;
    setup.hidden = true;
    [soundId, recordSoundId, failSoundId, halfSoundId, floorSoundId].forEach(loadSound);
    beginLevel();
  }

  function pauseGame() {
    if (state !== 'playing' || isZen()) return;   /* Zen no tiene tiempo: no se pausa */
    remaining = Math.max(0, (deadline - performance.now()) / 1000);
    cancelAnimationFrame(raf);
    setState('paused');
    stopCurrent();
    clearSelection();
    showTime(remaining);
    $('ov-title').textContent = 'Pausa';
    $('ov-text').textContent = 'El tiempo está detenido.';
    overlay.hidden = false;
    contBtn.hidden = false;
    contBtn.textContent = 'Continuar';
  }

  function resumeGame() {
    if (state !== 'paused') return;
    overlay.hidden = true;
    contBtn.hidden = true;
    startClock();
  }

  function levelClear() {
    addLevelCount();   /* suma al total de niveles para las insignias */
    setState('between');
    cancelAnimationFrame(raf);
    var bonus = Math.floor(remaining) * SECOND_BONUS;
    addScore(bonus);
    var reward = grantRewards(level);
    var levelSound = '';
    if (total <= minTime && floorSoundId) levelSound = floorSoundId;
    else if (remaining / total >= 0.5) levelSound = halfSoundId;
    if (!(reactOptsOn() && reactNoLevel)) playSound(levelSound);   /* «Quitar sonido de nivel completo» (Reacción + instantáneo) */
    statusEl.textContent = 'Nivel ' + level + ' completo. +' + bonus + ' por el tiempo que sobró.' +
      (reward.coins ? ' +' + reward.coins + ' monedas.' : '') + (reward.gems ? ' +' + reward.gems + (reward.gems === 1 ? ' diamante.' : ' diamantes.') : '') + (levelNote ? ' ' + levelNote : '');
    levelNote = '';
    clearTimeout(levelTimer);
    levelTimer = setTimeout(function () {
      if (state !== 'between') return;
      level += 1;
      beginLevel();
    }, instantOn() ? 0 : LEVEL_PAUSE_MS);   /* modo instantáneo: el siguiente nivel empieza ya */
  }

  function gameOver(why) {   /* why === 'error': terminó por un error en modo «Un error» */
    setState('over');
    cancelAnimationFrame(raf);
    clearTimeout(levelTimer);
    if (why !== 'error') showTime(0);
    var record = score > bestAtStart && score > 0;
    $('ov-title').textContent = record ? '¡Nuevo récord!' : (why === 'error' ? 'Te equivocaste' : 'Se acabó el tiempo');
    $('ov-text').textContent = 'Nivel ' + level + ' en ' + cfg.label + ', con ' + score + ' puntos.';
    overlay.hidden = false;
    contBtn.textContent = 'Continuar';
    contBtn.hidden = false;
    contBtn.focus();
    statusEl.textContent = '';
    playSound(record ? recordSoundId : failSoundId);
    setTimeout(awardBadges, 700);   /* entrega de insignias nuevas (si las hay) */
  }

  function showMenu() {
    clearInterval(countTimer);
    $('ov-count').hidden = true;
    clearTimeout(levelTimer);
    clearTimeout(timeupTimer);
    overlay.classList.remove('timeup');
    cancelAnimationFrame(raf);
    stopCurrent();
    setState('idle');
    score = 0; level = 1; total = cfg.base;
    loadBest();
    buildBoard();
    statusEl.textContent = '';
    showStats();
    showTime(cfg.base);
    updateHint();
    var m = modeById(modeKey) || MODES[0];
    $('ov-title').textContent = m.title || m.label;
    $('ov-text').textContent = m.desc;
    var dt = rules().diffText;
    Array.prototype.forEach.call(document.querySelectorAll('input[name="diff"]'), function (r) {
      r.parentNode.querySelector('small').textContent = dt[r.value];
    });
    $('only-match').parentNode.hidden = modeKey !== 'clasico';
    /* Zen: se oculta lo que no aplica (puntos, récord, nivel, cronómetro y bono de recompensas) */
    syncMinSlider();
    $('zen-opts').hidden = !isZen();
    $('two-opts').hidden = modeKey !== 'doscolores';
    $('err-opts').hidden = !(modeKey === 'clasico' || modeKey === 'doscolores' || modeKey === 'reaccion');
    if (syncErrRadiosFn) syncErrRadiosFn();
    $('instant-opts').hidden = isZen();
    $('react-opts').hidden = !reactOptsOn();
    document.querySelector('.stats').hidden = isZen();
    document.querySelector('.timer').hidden = isZen();
    Array.prototype.forEach.call(document.querySelectorAll('.diffs:not(.modes) .bonus'), function (b) { b.hidden = isZen(); });
    contBtn.hidden = true;
    setup.hidden = false;
    overlay.hidden = false;
  }

  function setDifficulty(key) {
    if (!DIFFS[key]) return;
    diffKey = key;
    cfg = DIFFS[key];
    store(DIFF_KEY, key);
    showMenu();
  }

  function setMode(key) {
    var m = modeById(key);
    if (!m || !m.available) return;
    modeKey = key;
    store(MODE_KEY, key);
    loadMin();   /* cada modo tiene su propio tiempo mínimo */
    showMenu();
  }

  function onTile(tile) {
    if (state !== 'playing') return;
    rules().tap(tile);
  }

  /* ---------- eventos ---------- */
  /* Reacción y Zen responden en pointerdown (menos latencia que click). */
  function fastTap() { return modeKey === 'reaccion' || isZen(); }
  board.addEventListener('click', function (e) {
    if (fastTap() && e.detail !== 0) return;   /* ya se atendió en pointerdown (detail 0 = teclado) */
    var t = e.target.closest('.tile');
    if (t) onTile(t);
  });
  board.addEventListener('pointerdown', function (e) {
    if (!fastTap() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    var t = e.target.closest('.tile');
    if (t) onTile(t);
  });
  $('play').addEventListener('click', startGame);
  contBtn.addEventListener('click', function () {
    if (state === 'paused') resumeGame(); else showMenu();
  });
  /* Confirmación antes de volver al menú (todos los modos). Si la partida ya terminó no hay nada que perder.
     Al abrirla se pausa el reloj; entre niveles se frena el avance automático y se reanuda si el jugador cancela. */
  var confirmDlg = $('confirm-dialog'), confirmFromBetween = false;
  function closeConfirm() { if (confirmDlg.close) confirmDlg.close(); else confirmDlg.removeAttribute('open'); }
  function askMenu() {
    if (state === 'idle' || state === 'over' || state === 'timeup') { showMenu(); return; }
    if (confirmDlg.hasAttribute('open')) return;
    confirmFromBetween = state === 'between';
    if (confirmFromBetween) clearTimeout(levelTimer); else pauseGame();   /* pauseGame no hace nada en Zen */
    if (confirmDlg.showModal) confirmDlg.showModal(); else confirmDlg.setAttribute('open', '');
    $('confirm-no').focus();
  }
  $('confirm-yes').addEventListener('click', function () {
    confirmFromBetween = false;
    closeConfirm();
    showMenu();
    $('play').focus();
    setTimeout(awardBadges, 300);   /* por si se ganó una insignia antes de salir */
  });
  $('confirm-no').addEventListener('click', function () {
    closeConfirm();
    if (confirmFromBetween && state === 'between') { confirmFromBetween = false; level += 1; beginLevel(); }
  });
  confirmDlg.addEventListener('cancel', function () {   /* tecla Esc = seguir jugando */
    if (confirmFromBetween && state === 'between') { confirmFromBetween = false; level += 1; beginLevel(); }
  });
  backBtn.addEventListener('click', askMenu);
  pauseBtn.addEventListener('click', function () {
    if (state === 'playing') pauseGame(); else if (state === 'paused') resumeGame();
  });

  /* Menú de modos: se construye desde modes.js. Los no disponibles salen desactivados. */
  (function buildModes() {
    var box = $('modes');
    MODES.forEach(function (m) {
      var label = document.createElement('label');
      label.className = 'diff';
      var input = document.createElement('input');
      input.type = 'radio'; input.name = 'mode'; input.value = m.id;
      input.checked = m.id === modeKey;
      input.disabled = !m.available;
      var span = document.createElement('span');
      var b = document.createElement('b'); b.textContent = m.label;
      span.appendChild(b);
      if (!m.available) { var small = document.createElement('small'); small.textContent = 'Próximamente'; span.appendChild(small); }
      label.appendChild(input); label.appendChild(span);
      input.addEventListener('change', function () { if (input.checked) setMode(m.id); });
      box.appendChild(label);
    });
  })();

  /* Al salir de la app o cambiar de pestaña el tiempo se detiene en vez de seguir corriendo. */
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (state === 'playing') pauseGame();
      if (ctx && ctx.state === 'running') { try { ctx.suspend(); } catch (e) {} }
    } else {
      resumeCtx();
    }
  });
  window.addEventListener('pagehide', function () { if (state === 'playing') pauseGame(); });
  /* En PC, si la ventana pierde el foco (otra ventana, otro monitor) el tiempo también se detiene. */
  window.addEventListener('blur', function () { if (state === 'playing') pauseGame(); });

  /* Teclas: Escape pausa / reanuda */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (state === 'playing') pauseGame(); else if (state === 'paused') resumeGame();
  });

  Array.prototype.forEach.call(document.querySelectorAll('input[name="diff"]'), function (r) {
    var bonus = Math.round(((DIFFS[r.value].reward || 1) - 1) * 100);
    if (bonus > 0) {
      var tag = document.createElement('em');
      tag.className = 'bonus';
      tag.textContent = '+' + bonus + '% recompensas';
      r.parentNode.querySelector('span').appendChild(tag);
      r.setAttribute('aria-label', DIFFS[r.value].label + ': ' + bonus + '% más de recompensas');
    }
    r.checked = (r.value === diffKey);
    r.addEventListener('change', function () { if (r.checked) setDifficulty(r.value); });
  });

  errMode = load(ERR_KEY);
  if (!ERR_BONUS[errMode]) errMode = 'ninguna';
  errModeReact = load(ERR_REACT_KEY) === 'instakill' ? 'instakill' : 'ninguna';
  /* Los radios reflejan el modo actual: en Reacción no existe «Penalización» (ya tiene la suya) y «Normal» cuesta 1,5 s. */
  function syncErrRadios() {
    var react = modeKey === 'reaccion', cur = errCurrentSaved();
    Array.prototype.forEach.call(document.querySelectorAll('input[name="err"]'), function (r) {
      r.checked = (r.value === cur);
      r.parentNode.hidden = react && r.value === 'tiempo';
      if (r.value === 'ninguna') r.parentNode.querySelector('small').textContent = react ? '−1,5 s por error' : 'Sin castigo';
    });
  }
  syncErrRadiosFn = syncErrRadios;
  Array.prototype.forEach.call(document.querySelectorAll('input[name="err"]'), function (r) {
    r.addEventListener('change', function () {
      if (!r.checked) return;
      if (modeKey === 'reaccion') { errModeReact = r.value; store(ERR_REACT_KEY, errModeReact); }
      else { errMode = r.value; store(ERR_KEY, errMode); }
    });
  });
  syncErrRadios();

  instant = load(INSTANT_KEY) === '1';
  var instantBox = $('instant');
  instantBox.checked = instant;
  instantBox.addEventListener('change', function () {
    instant = instantBox.checked;
    store(INSTANT_KEY, instant ? '1' : '0');
    $('react-opts').hidden = !reactOptsOn();
  });
  reactNoLevel = load(REACT_NOLEVEL_KEY) === '1';
  reactNoClick = load(REACT_NOCLICK_KEY) === '1';
  [['react-nolevel', REACT_NOLEVEL_KEY, function (v) { reactNoLevel = v; }, reactNoLevel],
   ['react-noclick', REACT_NOCLICK_KEY, function (v) { reactNoClick = v; }, reactNoClick]].forEach(function (o) {
    var box = $(o[0]);
    box.checked = o[3];
    box.addEventListener('change', function () { o[2](box.checked); store(o[1], box.checked ? '1' : '0'); });
  });

  var twoSoundBox = $('two-sound');
  twoSound = load(TWO_SOUND_KEY) !== '0';
  twoSoundBox.checked = twoSound;
  twoSoundBox.addEventListener('change', function () {
    twoSound = twoSoundBox.checked;
    store(TWO_SOUND_KEY, twoSound ? '1' : '0');
  });

  var zenSlowBox = $('zen-slow');
  zenSlow = load(ZEN_SLOW_KEY) === '1';
  zenSlowBox.checked = zenSlow;
  zenSlowBox.addEventListener('change', function () {
    zenSlow = zenSlowBox.checked;
    store(ZEN_SLOW_KEY, zenSlow ? '1' : '0');
  });

  syncMinSlider();
  minInput.addEventListener('input', function () {
    minTime = parseInt(minInput.value, 10);
    minOut.textContent = minTime + ' s';
    store(minKey(), minTime);
    updateHint();
  });

  /* ---------- selectores de sonido ---------- */
  function fillSelect(sel, list) {
    list.forEach(function (s) {
      var o = document.createElement('option');
      o.value = s.id;
      o.textContent = s.label;
      sel.appendChild(o);
    });
  }

  /* Configura un selector: categoría (carpeta de sonidos/), clave de almacenamiento, setter y valor por defecto.
     En el almacenamiento se guarda solo el id ("madera"); el juego usa internamente la ruta "toque/madera"
     (carpeta + id), porque un mismo id puede existir en varias carpetas. */
  function setupSound(selId, cat, key, assign, def) {
    var list = SND[cat] || [], dir = DIRS[cat] || cat;
    var sel = $(selId), savedId = def || '';
    function path(id) { return id ? dir + '/' + id : ''; }
    fillSelect(sel, list);
    var raw = load(key);
    if (raw !== null) savedId = raw;
    if (savedId && !list.some(function (s) { return s.id === savedId; })) savedId = '';
    sel.value = savedId;
    assign(path(savedId));
    sel.addEventListener('change', function () {
      var id = sel.value, k = path(id);
      assign(k);
      store(key, id);
      if (!id) return;
      resumeCtx();
      var ld = loadSound(k);
      Promise.resolve(ld).then(function () { if (sel.value === id) playSound(k); });
    });
  }

  var SND = window.PC_SOUNDS || { tap: [], level: [], record: [], fail: [] };
  var DIRS = window.PC_SOUND_DIRS || { tap: 'toque', level: 'nivel-completo', record: 'nuevo-record', fail: 'derrota' };
  setupSound('sound', 'tap', SOUND_KEY, function (v) { soundId = v; }, 'madera');
  setupSound('sound-record', 'record', REC_KEY, function (v) { recordSoundId = v; }, 'reto-completado');
  setupSound('sound-fail', 'fail', FAIL_KEY, function (v) { failSoundId = v; }, 'violin-triste');
  setupSound('sound-half', 'level', HALF_KEY, function (v) { halfSoundId = v; }, 'exito');
  setupSound('sound-floor', 'level', FLOOR_KEY, function (v) { floorSoundId = v; }, 'critico');

  var onlyBox = $('only-match'), volInput = $('volume'), volOut = $('vol-out'), volTimer = 0;
  onlyMatch = load(ONLY_KEY) === '1';
  onlyBox.checked = onlyMatch;
  onlyBox.addEventListener('change', function () {
    onlyMatch = onlyBox.checked;
    store(ONLY_KEY, onlyMatch ? '1' : '0');
  });
  var sv = parseInt(load(VOL_KEY), 10);
  if (sv >= 0 && sv <= 100) volume = sv / 100;
  volInput.value = Math.round(volume * 100);
  volOut.textContent = Math.round(volume * 100) + '%';
  volInput.addEventListener('input', function () {
    volume = parseInt(volInput.value, 10) / 100;
    volOut.textContent = volInput.value + '%';
    store(VOL_KEY, volInput.value);
    clearTimeout(volTimer);
    volTimer = setTimeout(function () { playSound(); }, 150);
  });

  /* ---------- monedas y diamantes ---------- */
  var COINS_KEY = PREFIX + 'monedas', GEMS_KEY = PREFIX + 'diamantes';
  var COIN_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#F5B301"/><circle cx="12" cy="12" r="6.5" fill="none" stroke="#B57F00" stroke-width="2"/></svg>';
  var GEM_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12l4 6-10 12L2 9z" fill="#2FB7F3"/><path d="M2 9h20M9 3l-3 6 6 12 6-12-3-6" fill="none" stroke="#0B7FB5" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  var shown = { coins: 0, gems: 0 };   /* lo que muestra el contador (sube moneda a moneda mientras llegan) */

  function saved(key) { return parseInt(load(key), 10) || 0; }
  function paintWallet() {
    $('coins').textContent = shown.coins;
    $('diamonds').textContent = shown.gems;
    $('shop-coins').textContent = shown.coins;
    $('shop-diamonds').textContent = shown.gems;
  }
  function showWallet() {
    shown.coins = saved(COINS_KEY);
    shown.gems = saved(GEMS_KEY);
    paintWallet();
  }

  /* Premios: cada 5 niveles completados, 20 monedas (el doble desde el nivel 100).
     Desde el nivel 100, además, 1 diamante por cada nivel completado.
     Todo se multiplica por el bono de la dificultad (cfg.reward). Los diamantes con ×1,5 salen alternando 1 y 2
     (media exacta de 1,5 por nivel), así nunca hay fracciones. */
  function rewardForLevel(l) {
    var m = (cfg.reward || 1) * ERR_BONUS[errActive()];   /* bono de dificultad × bono de «Al equivocarte» */
    var coins = l % COINS_EVERY === 0 ? COINS_REWARD * (l >= GEMS_FROM_LEVEL ? 2 : 1) : 0;
    var gems = 0;
    if (l >= GEMS_FROM_LEVEL) {
      var k = l - GEMS_FROM_LEVEL + 1;
      gems = Math.floor(k * m + 1e-9) - Math.floor((k - 1) * m + 1e-9);
    }
    return { coins: coins ? Math.round(coins * m) + (isZen() ? 0 : minBonusCoins()) : 0, gems: gems };   /* + bono por tiempo mínimo bajo */
  }
  function grantRewards(l) {
    var r = rewardForLevel(l);
    if (r.coins) store(COINS_KEY, saved(COINS_KEY) + r.coins);   /* se guarda al instante; la animación solo mueve el contador */
    if (r.gems) store(GEMS_KEY, saved(GEMS_KEY) + r.gems);
    if (r.coins || r.gems) flyRewards(r);
    return r;
  }

  /* Cascada: las monedas salen de la parte superior del cronómetro y viajan hasta su contador. */
  var fxLayer = null;
  function flyRewards(r) {
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !document.body.animate) { showWallet(); return; }
    if (!fxLayer) { fxLayer = document.createElement('div'); fxLayer.className = 'fx'; fxLayer.setAttribute('aria-hidden', 'true'); document.body.appendChild(fxLayer); }
    var track = document.querySelector('.track').getBoundingClientRect();
    var queue = [];
    for (var i = 0; i < r.coins; i++) queue.push('coins');
    for (var j = 0; j < r.gems; j++) queue.push('gems');
    var STEP = r.coins > 20 ? 30 : 45;          /* ms entre una pieza y la siguiente */
    var last = 0, lands = [];
    queue.forEach(function (kind, n) {
      var chip = (kind === 'coins' ? $('coins') : $('diamonds')).parentNode.getBoundingClientRect();
      var size = kind === 'coins' ? 20 : 26;
      var sx = track.left + 12 + Math.random() * Math.max(0, track.width - 24);
      var sy = track.top - size / 2;
      var tx = chip.left + 8 + 11 - size / 2, ty = chip.top + chip.height / 2 - size / 2;
      var p = document.createElement('div');
      p.className = 'fx-item';
      p.style.cssText = 'left:' + (sx - size / 2) + 'px;top:' + sy + 'px;width:' + size + 'px;height:' + size + 'px';
      p.innerHTML = kind === 'coins' ? COIN_SVG : GEM_SVG;
      fxLayer.appendChild(p);
      var dx = tx - sx + size / 2, dy = ty - sy;
      var spread = (Math.random() - 0.5) * 70, dur = 650 + Math.random() * 250, delay = n * STEP;
      last = Math.max(last, delay + dur);
      var anim = p.animate([
        { transform: 'translate(0,0) scale(0.5)', opacity: 0 },
        { transform: 'translate(' + spread + 'px,18px) scale(1)', opacity: 1, offset: 0.25 },
        { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(0.8)', opacity: 1 }
      ], { duration: dur, delay: delay, easing: 'cubic-bezier(.45,.05,.55,.95)', fill: 'both' });
      var done = false;
      function land() {
        if (done) return; done = true;
        p.remove();
        shown[kind] += 1;
        paintWallet();
        var chipEl = (kind === 'coins' ? $('coins') : $('diamonds')).parentNode;
        chipEl.classList.remove('pulse'); void chipEl.offsetWidth; chipEl.classList.add('pulse');
      }
      anim.onfinish = land;
      lands.push(function () { anim.cancel(); land(); });
    });
    /* Red de seguridad: si el navegador pausa las animaciones (app en segundo plano), las piezas que no
       llegaron se acreditan igual y el contador queda correcto. */
    setTimeout(function () { lands.forEach(function (f) { f(); }); }, last + 300);
  }

  /* ---------- ventanas (ajustes de audio y tienda) ---------- */
  function bindDialog(openBtn, dlg, closeBtn) {
    openBtn.addEventListener('click', function () {
      resumeCtx();
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    });
    function close() {
      stopCurrent();
      if (dlg.close) dlg.close(); else dlg.removeAttribute('open');
      openBtn.focus();
    }
    closeBtn.addEventListener('click', close);
    dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });   /* toque fuera de la ventana */
    dlg.addEventListener('close', stopCurrent);
  }
  bindDialog($('gear'), $('audio-dialog'), $('audio-close'));
  bindDialog($('shop-open'), $('shop-dialog'), $('shop-close'));

  /* ---------- skins personalizadas (Tienda → «Personalizado» · Inventario) ---------- */
  /* Una skin = nombre + 12 imágenes (una por cada color/forma de COLORS, en el mismo orden) que sustituyen a los cuadrados.
     Se guardan SOLO en este dispositivo (localStorage, como data-URL ya recortada a cuadrado y reducida a SKIN_PX).
     Cuesta SKIN_COINS monedas + SKIN_GEMS diamantes; se pueden comprar varias y se equipan desde el Inventario.
     La partida usa skinImgs (las 12 imágenes de la skin equipada, o null = clásico) en paintTile() → applySkin(). */
  var SKINS_KEY = PREFIX + 'skins', SKIN_ON_KEY = PREFIX + 'skin-equipada';
  var SKIN_COINS = 200, SKIN_GEMS = 60, SKIN_NAME_MAX = 20, SKIN_PX = 192;
  var DATA_IMG = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+\/=]+$/;
  var skins = [], equippedId = '', draft = { name: '', imgs: [] }, pickSlot = -1;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
  function cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function chipHtml(svg, n) { return '<span class="chip">' + svg + '<strong>' + n + '</strong></span>'; }   /* solo constantes y números */
  function findSkin(id) { for (var i = 0; i < skins.length; i++) if (skins[i].id === id) return skins[i]; return null; }
  function validSkin(k) {
    return !!k && typeof k.id === 'string' && typeof k.name === 'string' && Array.isArray(k.imgs) && k.imgs.length === COLORS.length &&
      k.imgs.every(function (u) { return typeof u === 'string' && DATA_IMG.test(u); });
  }

  /* Devuelve false solo si el dispositivo NO tiene espacio (entonces no se cobra nada).
     Si localStorage no existe (modo privado) se guarda en memoria durante la sesión, como el resto de datos. */
  function saveSkins(list) {
    var json = JSON.stringify(list);
    try { localStorage.setItem(SKINS_KEY, json); mem[SKINS_KEY] = json; return true; } catch (e) {}
    try { localStorage.setItem(PREFIX + 'test', '1'); localStorage.removeItem(PREFIX + 'test'); return false; } catch (e2) {}
    mem[SKINS_KEY] = json;
    return true;
  }
  function applyEquipped() {
    var k = findSkin(equippedId);
    skinImgs = k ? k.imgs : null;
    if (!k) equippedId = '';
  }
  function skinsInit() {
    try {
      var arr = JSON.parse(load(SKINS_KEY) || '[]');
      skins = Array.isArray(arr) ? arr.filter(validSkin) : [];
    } catch (e) { skins = []; }
    equippedId = load(SKIN_ON_KEY) || '';
    applyEquipped();
  }
  function repaintBoard() {
    Array.prototype.forEach.call(board.children, function (t) {
      var c = colorByName(t.dataset.color);
      if (c) applySkin(t, c);
    });
  }

  /* Cuadradito de vista previa: la imagen de la skin, o el color y la forma originales si no hay imagen. */
  function previewCell(i, img) {
    var c = el('span', 'pv');
    if (img) { c.style.backgroundImage = 'url("' + img + '")'; return c; }
    c.style.setProperty('--tc', COLORS[i].c);
    var g = el('span', 'glyph');
    setGlyph(g, COLORS[i]);
    c.appendChild(g);
    return c;
  }
  function previewGrid(box, imgs) {
    box.textContent = '';
    COLORS.forEach(function (c, i) { box.appendChild(previewCell(i, imgs ? imgs[i] : '')); });
  }

  /* Imagen → data-URL cuadrada de SKIN_PX (recorta el centro). WebP si el navegador lo permite; si no, JPEG. */
  function readImage(file) {
    return new Promise(function (ok, fail) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        try {
          var side = Math.min(img.naturalWidth, img.naturalHeight);
          if (!side) throw new Error('vacía');
          var cv = document.createElement('canvas');
          cv.width = cv.height = SKIN_PX;
          var g = cv.getContext('2d');
          g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, SKIN_PX, SKIN_PX);
          var out = cv.toDataURL('image/webp', 0.85);
          if (out.indexOf('data:image/webp') !== 0) {
            g.globalCompositeOperation = 'destination-over';
            g.fillStyle = '#1B1F27';
            g.fillRect(0, 0, SKIN_PX, SKIN_PX);
            out = cv.toDataURL('image/jpeg', 0.85);
          }
          ok(out);
        } catch (e) { fail(e); }
        URL.revokeObjectURL(url);
      };
      img.onerror = function () { URL.revokeObjectURL(url); fail(new Error('no se pudo leer')); };
      img.src = url;
    });
  }

  /* --- pestañas y paneles --- */
  function showPanel(name) {
    ['shop', 'create', 'inv'].forEach(function (n) { $('panel-' + n).hidden = n !== name; });
    var inv = name === 'inv';
    $('tab-shop').setAttribute('aria-selected', inv ? 'false' : 'true');
    $('tab-inv').setAttribute('aria-selected', inv ? 'true' : 'false');
  }
  function setTab(t, note) {
    if (t === 'inv') { renderInventory(); $('inv-note').textContent = note || ''; showPanel('inv'); }
    else { renderShop(); showPanel('shop'); }
  }

  /* --- Tienda --- */
  function renderShop() {
    $('skin-price').innerHTML = chipHtml(COIN_SVG, SKIN_COINS) + chipHtml(GEM_SVG, SKIN_GEMS);
    previewGrid($('skin-sample'), null);
    var needC = Math.max(0, SKIN_COINS - saved(COINS_KEY)), needG = Math.max(0, SKIN_GEMS - saved(GEMS_KEY));
    var lack = needC > 0 || needG > 0, parts = [];
    if (needC) parts.push(needC + (needC === 1 ? ' moneda' : ' monedas'));
    if (needG) parts.push(needG + (needG === 1 ? ' diamante' : ' diamantes'));
    $('skin-price').classList.toggle('lack', lack);
    $('skin-lack').hidden = !lack;
    $('skin-lack').textContent = lack ? 'Te faltan ' + parts.join(' y ') + '. Puedes preparar tu skin mientras tanto.' : '';
  }

  /* --- Creador --- */
  function skinMsg(text, good) {
    var m = $('skin-msg');
    m.textContent = text || '';
    m.classList.toggle('ok', !!good);
  }
  function filledCount() { var n = 0; for (var i = 0; i < COLORS.length; i++) if (draft.imgs[i]) n++; return n; }
  function renderSlots() {
    var box = $('skin-slots');
    box.textContent = '';
    COLORS.forEach(function (c, i) {
      var wrap = el('div', 'slot-wrap'), b = el('button', 'slot'), has = !!draft.imgs[i];
      b.type = 'button';
      b.setAttribute('aria-label', 'Imagen para ' + c.n + (has ? ' (cambiar)' : ' (elegir)'));
      if (has) { b.classList.add('filled'); b.style.backgroundImage = 'url("' + draft.imgs[i] + '")'; }
      else { b.appendChild(previewCell(i, '')); b.appendChild(el('span', 'plus', '+')); }
      b.addEventListener('click', function () { pickSlot = i; $('skin-file').value = ''; $('skin-file').click(); });
      wrap.appendChild(b);
      wrap.appendChild(el('small', '', cap(c.n)));
      box.appendChild(wrap);
    });
    $('img-count').textContent = filledCount() + '/' + COLORS.length;
  }
  function openCreator() {
    $('skin-name').value = draft.name;
    $('name-count').textContent = draft.name.length + '/' + SKIN_NAME_MAX;
    $('skin-buy').textContent = 'Comprar por ' + SKIN_COINS + ' monedas y ' + SKIN_GEMS + ' diamantes';
    skinMsg('');
    renderSlots();
    showPanel('create');
  }
  /* slot >= 0: cambia esa imagen. slot < 0: rellena los huecos vacíos en orden. */
  function putImages(files, slot) {
    if (!files.length) return;
    var targets = [];
    if (slot >= 0) targets = [slot];
    else for (var i = 0; i < COLORS.length && targets.length < files.length; i++) if (!draft.imgs[i]) targets.push(i);
    if (!targets.length) { skinMsg('Todos los huecos están llenos. Toca uno para cambiar su imagen.'); return; }
    skinMsg('Procesando imágenes…', true);
    var jobs = targets.map(function (t, n) {
      return readImage(files[n]).then(function (url) { draft.imgs[t] = url; return true; }, function () { return false; });
    });
    Promise.all(jobs).then(function (r) {
      var bad = r.filter(function (x) { return !x; }).length;
      renderSlots();
      skinMsg(bad ? (bad === 1 ? 'No se pudo leer 1 imagen.' : 'No se pudieron leer ' + bad + ' imágenes.') + ' Prueba con otro archivo.' : '', !bad);
    });
  }
  function newSkinId() { return 's' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); }
  function buySkin() {
    var name = draft.name.replace(/\s+/g, ' ').trim().slice(0, SKIN_NAME_MAX);
    if (!name) { skinMsg('Ponle un nombre a la skin.'); $('skin-name').focus(); return; }
    var missing = COLORS.length - filledCount();
    if (missing) { skinMsg('Faltan ' + missing + (missing === 1 ? ' imagen' : ' imágenes') + ': se necesitan las ' + COLORS.length + '.'); return; }
    var coins = saved(COINS_KEY), gems = saved(GEMS_KEY);
    if (coins < SKIN_COINS || gems < SKIN_GEMS) {
      var f = [];
      if (coins < SKIN_COINS) f.push((SKIN_COINS - coins) + ' monedas');
      if (gems < SKIN_GEMS) f.push((SKIN_GEMS - gems) + ' diamantes');
      skinMsg('No te alcanza: te faltan ' + f.join(' y ') + '.');
      return;
    }
    var skin = { id: newSkinId(), name: name, imgs: draft.imgs.slice(0, COLORS.length) };
    var next = skins.concat([skin]);
    if (!saveSkins(next)) { skinMsg('No hay espacio en este dispositivo para otra skin. No se ha cobrado nada.'); return; }
    skins = next;
    store(COINS_KEY, coins - SKIN_COINS);
    store(GEMS_KEY, gems - SKIN_GEMS);
    showWallet();
    draft = { name: '', imgs: [] };
    setTab('inv', '¡Compraste «' + name + '»! Equípala cuando quieras.');
  }

  /* --- Inventario --- */
  function invCard(k) {
    var card = el('div', 'inv-card' + (equippedId === k.id ? ' on' : '')), grid = el('div', 'pv-grid'), info = el('div', 'inv-info');
    grid.setAttribute('aria-hidden', 'true');
    previewGrid(grid, k.imgs);
    info.appendChild(el('b', '', k.name));
    if (!k.imgs) info.appendChild(el('p', '', 'Los cuadrados originales.'));
    var btn = el('button', 'equip', equippedId === k.id ? 'Equipada' : 'Equipar');
    btn.type = 'button';
    btn.disabled = equippedId === k.id;
    btn.setAttribute('aria-label', (equippedId === k.id ? 'Equipada: ' : 'Equipar ') + k.name);
    btn.addEventListener('click', function () {
      equippedId = k.id;
      store(SKIN_ON_KEY, equippedId);
      applyEquipped();
      repaintBoard();
      renderInventory();
      $('inv-note').textContent = k.imgs ? '«' + k.name + '» equipada.' : 'Skin original equipada.';
    });
    info.appendChild(btn);
    card.appendChild(grid);
    card.appendChild(info);
    return card;
  }
  function renderInventory() {
    var box = $('inv-list');
    box.textContent = '';
    box.appendChild(invCard({ id: '', name: 'Clásico', imgs: null }));
    skins.forEach(function (k) { box.appendChild(invCard(k)); });
    $('inv-foot').textContent = skins.length ? 'Las skins se guardan solo en este dispositivo.' : 'Todavía no tienes skins personalizadas: cómpralas en la Tienda. Se guardan solo en este dispositivo.';
  }

  /* --- eventos --- */
  $('shop-open').addEventListener('click', function () { setTab('shop'); });
  $('inv-open').addEventListener('click', function () {
    setTab('inv');
    resumeCtx();
    var d = $('shop-dialog');
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  });
  $('tab-shop').addEventListener('click', function () { setTab('shop'); });
  $('tab-inv').addEventListener('click', function () { setTab('inv'); });
  $('skin-open').addEventListener('click', openCreator);
  $('create-back').addEventListener('click', function () { setTab('shop'); });
  $('skin-name').addEventListener('input', function () {
    draft.name = $('skin-name').value;
    $('name-count').textContent = draft.name.length + '/' + SKIN_NAME_MAX;
  });
  $('skin-file').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    if (f && pickSlot >= 0) putImages([f], pickSlot);
  });
  $('skin-multi').addEventListener('click', function () { $('skin-files').value = ''; $('skin-files').click(); });
  $('skin-files').addEventListener('change', function (e) { putImages(Array.prototype.slice.call(e.target.files || [], 0, COLORS.length), -1); });
  $('skin-buy').addEventListener('click', buySkin);

  /* ---------- insignias ---------- */
  /* Se cuentan TODOS los niveles completados (Pares, Dos colores y Reacción; Zen no tiene niveles), sin importar el modo.
     Bronce 100 · Plata 200 · Oro 500 · Diamante 1000 y, además, una insignia «Prestigio» por cada 1000 niveles (1000 = 1, 2000 = 2…).
     BADGE_SEEN_KEY guarda el total en la última entrega, así cada insignia se celebra una sola vez. */
  var BADGE_TIERS = [
    { id: 'bronce',   name: 'Bronce',   at: 100,  c1: '#E8A15E', c2: '#8C5522' },
    { id: 'plata',    name: 'Plata',    at: 200,  c1: '#F1F4F8', c2: '#8A94A1' },
    { id: 'oro',      name: 'Oro',      at: 500,  c1: '#FFD95A', c2: '#B57F00' },
    { id: 'diamante', name: 'Diamante', at: 1000, c1: '#7FDBFF', c2: '#0B7FB5', gem: true }
  ];
  var PRESTIGE = { id: 'prestigio', name: 'Prestigio', per: 1000, c1: '#D9A8FF', c2: '#6A2FB0', star: true };
  var totalLevels = parseInt(load(LEVELS_KEY), 10) || 0;
  var badgeUid = 0, awardQueue = [];

  function addLevelCount() {
    totalLevels += 1;
    store(LEVELS_KEY, String(totalLevels));
  }

  /* Dibujo de la insignia (SVG). Para Prestigio, debajo va el número de miles. */
  function badgeHTML(t, num) {
    var g = 'bg' + (++badgeUid);
    var inner = t.star
      ? '<path d="M50 24l7.6 15.4 17 2.5-12.3 12 2.9 16.9L50 62.8 34.8 70.8l2.9-16.9-12.3-12 17-2.5z" fill="#FFF3B0" stroke="' + t.c2 + '" stroke-width="2.5" stroke-linejoin="round"/>'
      : t.gem
        ? '<path d="M34 34h32l10 14-26 26-26-26z" fill="#FFFFFF" fill-opacity=".85" stroke="' + t.c2 + '" stroke-width="2.5" stroke-linejoin="round"/><path d="M24 48h52M42 34l-6 14 14 26 14-26-6-14" fill="none" stroke="' + t.c2 + '" stroke-width="2" stroke-linejoin="round"/>'
        : '<circle cx="50" cy="48" r="22" fill="none" stroke="' + t.c2 + '" stroke-width="3" opacity=".55"/><path d="M50 32l5.2 10.6 11.6 1.7-8.4 8.2 2 11.6L50 58.6 39.6 64.1l2-11.6-8.4-8.2 11.6-1.7z" fill="#FFFFFF" fill-opacity=".9"/>';
    var svg = '<svg viewBox="0 0 100 110" aria-hidden="true">' +
      '<defs><linearGradient id="' + g + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + t.c1 + '"/><stop offset="1" stop-color="' + t.c2 + '"/></linearGradient></defs>' +
      '<path d="M30 70 22 104l16-8 8 12 6-34z" fill="' + t.c2 + '"/><path d="M70 70l8 34-16-8-8 12-6-34z" fill="' + t.c1 + '"/>' +
      '<circle cx="50" cy="48" r="40" fill="url(#' + g + ')" stroke="' + t.c2 + '" stroke-width="3"/>' +
      '<circle cx="50" cy="48" r="32" fill="none" stroke="#FFFFFF" stroke-opacity=".45" stroke-width="2"/>' + inner + '</svg>';
    return '<div class="badge b-' + t.id + '">' + svg + (num !== undefined ? '<div class="badge-num">' + num + '</div>' : '') + '</div>';
  }

  /* Insignias conseguidas al pasar del total «a» al total «b», en orden. */
  function badgesBetween(a, b) {
    var out = [];
    BADGE_TIERS.forEach(function (t) { if (t.at > a && t.at <= b) out.push({ t: t }); });
    for (var k = Math.floor(a / PRESTIGE.per) + 1; k <= Math.floor(b / PRESTIGE.per); k++) out.push({ t: PRESTIGE, num: k });
    return out;
  }

  function renderBadges() {
    $('badges-total').textContent = 'Niveles completados: ' + totalLevels;
    var html = '';
    BADGE_TIERS.forEach(function (t) {
      var ok = totalLevels >= t.at;
      html += '<div class="badge-card' + (ok ? '' : ' locked') + '">' + badgeHTML(t) + '<b>' + t.name + '</b><small>' +
        (ok ? '¡Conseguida!' : t.at + ' niveles · faltan ' + (t.at - totalLevels)) + '</small></div>';
    });
    var k = Math.floor(totalLevels / PRESTIGE.per);
    html += '<div class="badge-card' + (k ? '' : ' locked') + '">' + badgeHTML(PRESTIGE, k) + '<b>Prestigio</b><small>' +
      'Una por cada 1000 niveles · faltan ' + (PRESTIGE.per * (k + 1) - totalLevels) + '</small></div>';
    $('badges-list').innerHTML = html;
  }

  var awardDlg = $('award-dialog');
  function showNextAward() {
    var a = awardQueue.shift();
    if (!a) return;
    $('award-badge').innerHTML = badgeHTML(a.t, a.num);
    $('award-title').textContent = a.num ? 'Prestigio ' + a.num : 'Insignia de ' + a.t.name;
    $('award-text').textContent = a.num
      ? 'Has completado ' + (a.num * PRESTIGE.per) + ' niveles en total.'
      : 'Has completado ' + a.t.at + ' niveles en total.';
    $('award-ok').textContent = awardQueue.length ? 'Siguiente' : 'Continuar';
    if (awardDlg.showModal) awardDlg.showModal(); else awardDlg.setAttribute('open', '');
    $('award-ok').focus();
  }
  function awardBadges() {
    var seen = parseInt(load(BADGE_SEEN_KEY), 10) || 0;
    if (totalLevels <= seen || awardDlg.hasAttribute('open')) return;
    store(BADGE_SEEN_KEY, String(totalLevels));   /* se marcan como entregadas ya, para que no se repitan */
    awardQueue = awardQueue.concat(badgesBetween(seen, totalLevels));
    if (awardQueue.length) showNextAward();
  }
  $('award-ok').addEventListener('click', function () { if (awardDlg.close) awardDlg.close(); else awardDlg.removeAttribute('open'); });
  awardDlg.addEventListener('close', function () {
    if (awardQueue.length) showNextAward();
    else if (!contBtn.hidden) contBtn.focus();
  });
  $('badges-open').addEventListener('click', renderBadges);
  bindDialog($('badges-open'), $('badges-dialog'), $('badges-close'));

  /* ---------- integración con la app nativa (Capacitor) ---------- */
  /* Todo está protegido: en el navegador o en Electron no hay Capacitor y simplemente no se ejecuta. */
  (function nativeShell() {
    var cap = window.Capacitor;
    if (!cap || !(cap.isNativePlatform && cap.isNativePlatform())) return;
    var P = cap.Plugins || {};
    /* Botón Atrás de Android: jugando → pausa · pausa/partida → menú · en el menú → salir de la app. */
    if (P.App && P.App.addListener) {
      P.App.addListener('backButton', function () {
        if (document.querySelector('dialog[open]')) { var d = document.querySelector('dialog[open]'); if (d.close) d.close(); return; }
        if (state === 'playing') { if (isZen()) askMenu(); else pauseGame(); }
        else if (state === 'paused' || state === 'between') askMenu();
        else if (state === 'over' || state === 'timeup') showMenu();
        else if (P.App.exitApp) P.App.exitApp();
      });
    }
    /* En teléfonos el juego está pensado en vertical; en tabletas se deja libre. */
    if (P.ScreenOrientation && P.ScreenOrientation.lock && Math.min(screen.width, screen.height) < 600) {
      try { var r = P.ScreenOrientation.lock({ orientation: 'portrait' }); if (r && r.catch) r.catch(function () {}); } catch (e) {}
    }
  })();

  /* ---------- arranque ---------- */
  showWallet();
  skinsInit();   /* antes de showMenu() para que el primer tablero ya use la skin equipada */
  showMenu();
  /* Precarga solo el sonido de toque; el resto se carga al pulsar Jugar o al elegirlo. */
  loadSound(soundId);
})();
