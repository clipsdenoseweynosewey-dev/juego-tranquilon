# CONTEXTO PARA IAs — Pares de color

> **Si eres una IA (Claude, ChatGPT, Gemini, Copilot, etc.) y vas a ayudar con este proyecto: lee este archivo completo antes de tocar nada.** Aquí está todo lo necesario para trabajar sin que el usuario tenga que explicarlo de nuevo. Si cambias algo importante, **actualiza este archivo** (sección «Registro de cambios»).

## 1. Qué es
Juego web de colores y formas, **sin dependencias ni build** (HTML + CSS + JS «vanilla», ES5 dentro de una IIFE). Se empaqueta como PWA, app Android/iOS (Capacitor) y escritorio (Electron). Todo el juego vive en `www/`. Idioma de la interfaz, comentarios y mensajes: **español**. Originalmente lo generó Claude; el usuario lo va mejorando por iteraciones con distintas IAs.

## 2. Reglas de trabajo con el usuario
- Responde en **español**.
- El usuario no es programador experto: explica los cambios en pocas líneas, di **qué archivos tocaste** y devuelve el proyecto completo (o los archivos modificados) listo para usar.
- Haz cambios **mínimos y localizados**; no reescribas archivos enteros ni cambies el estilo del código sin que lo pida.
- No añadas librerías ni herramientas de build: el proyecto es deliberadamente simple.
- Mantén el estilo: `var`, funciones `function`, comentarios `/* ... */` en español explicando el *porqué*.
- **Después de cualquier cambio ejecuta `npm run check`** (o `node scripts/check.js`) y valida la sintaxis de `game.js`.

## 3. Estructura
```
www/index.html          Estructura de la pantalla, menús y diálogos (IDs usados por game.js)
www/styles.css          Todos los estilos
www/game.js             TODA la lógica (modos, tiempo, puntuación, audio, monedas, tienda, shell nativo)
www/modes.js            Catálogo de modos (window.PC_MODES): id, nombre, descripción, available
www/sounds.js           Catálogo de sonidos (window.PC_SOUNDS) — GENERADO por scripts/sync-sounds.js
www/sw.js               Service worker (caché offline). Lista de archivos + VERSION de caché
www/sonidos/<cat>/*.mp3 Sonidos: toque/ nivel-completo/ nuevo-record/ derrota/  (ver sonidos/LEEME.md)
www/manifest.webmanifest, www/icons/   PWA
electron/main.js        Envoltura de escritorio (protocolo app://)
capacitor.config.json   Android / iOS
scripts/check.js        Verificador previo a empaquetar
scripts/sync-sounds.js  Regenera sounds.js y la lista de sw.js al añadir/quitar mp3
README.md               Cómo probar y empaquetar
.github/workflows/apk.yml  Compila el APK (debug) en GitHub Actions; ver README «Obtener el APK»
```
Probar: `npm start` (servidor estático sobre `www/`). **No abrir con `file://`** (los sonidos usan `fetch`).

## 4. Reglas del juego
Pantalla: marcador (puntos, récord, nivel), barra y cifra de tiempo, tablero de «cuadrados» (botones `.tile` con una forma/color), menú (`#setup`) con modo, dificultad, tiempo mínimo, tienda y ajustes de audio. Hay 12 colores, cada uno con forma propia (`COLORS` en `game.js`, ayuda a daltónicos).

**Dificultades** (`DIFFS`): `facil` 4×4 · `normal` 6×4 · `extremo` 8×6. Cada una define tamaño, nº de colores, segundos base, segundos que se pierden por nivel (`step`) y multiplicador de recompensas (×1 / ×1,5 / ×2).
⚠ En el modo Pares, `cols*rows` debe ser múltiplo de `2*colors` (todo color con nº par de cuadrados).

**Modos** (hay 4; `MODE_RULES` en `game.js` + `modes.js`). Cada modo implementa `build()` (arma el tablero del nivel), `tap(tile)` y opcionalmente `tick()` (se ejecuta cada fotograma). Al completar el nivel el modo llama a `levelClear()`.
| id | Nombre | Mecánica |
|---|---|---|
| `clasico` | Pares | Tocar dos cuadrados del mismo color hasta vaciar el tablero. |
| `doscolores` | Dos colores | Cada toque cambia el cuadrado al otro color; dejar todo de un solo color. Tamaños en `TWO_SIZES`, crecen con el nivel. El sonido de toque solo suena cada 3 toques (`planTwoSounds`). |
| `zen` | Zen | **Sin mecánica de juego**: dos colores al azar en tablero de ajedrez; cada toque cambia ese cuadrado al otro color y suena el sonido de toque elegido **en todos los toques**. Sin tiempo, puntos, niveles, récord, pausa ni fin de partida (se sale con «Menú»). La dificultad solo cambia el tamaño del tablero. Oculta marcador, cronómetro, «Tiempo mínimo» y el bono de recompensas. Opción **«Cambio lento»** (casilla `#zen-slow`, visible solo en Zen, se guarda en `zen-lento`): el cuadrado se desvanece 0,9 s, cambia y reaparece (`.zen-fade`), y el fondo del tablero se tiñe despacio del color del último toque (`.board.zen-slow`); se desactiva sola si el sistema pide «reducir movimiento». Usa `pointerdown`. Está en `buildZenBoard()` / `onZenTile()`; `isZen()` es la comprobación usada en `setState`, `pauseGame`, `beginLevel`, `showMenu`, `updateHint` y el botón Atrás nativo. |
| `reaccion` | Reacción | Todo verde; tras una espera aleatoria (0,8–2,2 s, **no gasta tiempo**) aparecen N rojos (`REACT_COUNT`: 1 / 3 / 5 según dificultad) y hay que tocarlos todos. Tocar verde (o adelantarse) resta `REACT_PENALTY_MS` (1,5 s). Puntos extra por rapidez. Usa `pointerdown` (no `click`) para menor latencia. |

**Tiempo por nivel:** `levelTime(l)` en `game.js`.
- Pares, Dos colores y **Reacción** (configurable, igual que los otros): `max(minTime, base − step·(nivel−1))`; el jugador elige `minTime` en el menú: de 3 a 30 s, y **en Reacción de 1 a 30 s** (`minFloor()`). Cada modo guarda su propio valor (`minKey()`; Reacción usa `minimo-reaccion`), y `loadMin()` lo recarga al cambiar de modo. Con 1 s, un solo error (penalización 1,5 s) termina la partida. Al tocar el mínimo sale el aviso «¡Tiempo límite!». En Reacción el reloj empieza a contar cuando aparece el primer rojo. Zen no tiene tiempo y oculta este ajuste.

**Zen y el reloj:** en Zen `beginLevel()` no arranca el reloj ni el bucle `frame()`; el estado pasa a `playing` directamente y `gameOver()`/`levelClear()` nunca se llaman. No hay recompensas (monedas/diamantes) ni récord en Zen.

**Estados** (`state`): `idle | playing | paused | between | timeup | over`. Se pausa sola al ocultar la app o perder el foco.

**Puntuación:** par/toque + `LEVEL_POINTS` + bonus por segundos sobrantes (`SECOND_BONUS` por segundo). Récord guardado por **modo y dificultad** (`bestKey()`).
**Recompensas:** cada 5 niveles, 20 monedas (×2 desde el nivel 100); desde el nivel 100 también diamantes. Se multiplican por `cfg.reward`. La ventana `#shop-dialog` tiene dos pestañas (**Tienda** e **Inventario**; el menú tiene un botón para cada una).

**Skins personalizadas** (código en `game.js`, sección «skins personalizadas»):
- Tienda → artículo **«Personalizado»**: cuesta `SKIN_COINS` = 200 monedas + `SKIN_GEMS` = 60 diamantes. «Comprar» abre el **creador** (`#panel-create`): nombre (máx. `SKIN_NAME_MAX` = 20), 12 huecos de imagen (uno por cada color de `COLORS`, mismo orden; en cada hueco se ve atenuado el cuadrado original que sustituye) con vista previa en vivo, y un botón para elegir varias imágenes a la vez. Valida nombre → 12 imágenes → saldo → espacio, y solo cobra si la skin se guardó bien. El borrador se conserva en memoria hasta comprar.
- Las imágenes se recortan en cuadrado y se reducen a `SKIN_PX` = 192 px (WebP, o JPEG si el navegador no codifica WebP) en `readImage()`.
- **Solo en el dispositivo:** se guardan en `localStorage` (`skins`, lista de `{id, name, imgs[12 data-URL]}`; `skin-equipada` = id equipado o vacío = Clásico). No hay nube ni sincronización. Si no cabe otra skin (cuota de ~5 MB), no se cobra y se avisa. Cada skin ocupa ~100–200 KB; si algún día hace falta más espacio, migrar a IndexedDB.
- Se pueden comprar varias; se acumulan en **Inventario** (`#panel-inv`), que siempre incluye «Clásico» (original). Cada tarjeta muestra la vista previa 4×3 de la skin y el botón Equipar. No hay opción de borrar skins (pendiente si se pide).
- **Cómo se aplica:** `skinImgs` (las 12 imágenes de la skin equipada o `null`); `paintTile()` llama a `applySkin()`, que pone la imagen de fondo y la clase `.skinned` (oculta la forma). Vale para todos los modos. `showMenu()` reconstruye el tablero, así que la skin se ve al instante; al equipar se repinta con `repaintBoard()`. La lógica del juego sigue usando `dataset.color`, no las imágenes.
- En **Reacción** el «fondo» es la imagen de Verde y el «objetivo» la de Rojo; el creador lo avisa.

## 5. Persistencia
`localStorage` con prefijo `pares-de-color-` a través de `store()/load()` (con respaldo en memoria si no hay localStorage). Claves: récord (por modo/dificultad), mínimo, dificultad, modo, sonidos elegidos, volumen, tiempo mínimo (`minimo`, y `minimo-reaccion`), monedas, diamantes, skins (`skins`, `skin-equipada`), cambio lento de Zen (`zen-lento`). **No cambies los nombres de las claves** o los usuarios perderán sus datos.

## 6. Cómo ampliar
- **Nuevo modo:** (guíate por Zen si no tiene tiempo/puntos, o por Reacción si usa el tiempo normal) añadir entrada en `modes.js` (`available: true`), reglas en `MODE_RULES` (`build`, `tap`, `diffText`, `tick` opcional) y, si procede, su tabla de tamaños. Su récord se guarda aparte automáticamente. Si el modo no usa tiempo, haz como Zen: saltar el reloj en `beginLevel()` y ocultar el ajuste en `updateHint()`.
- **Nuevo sonido:** copiar el `.mp3` a su carpeta y ejecutar `npm run sonidos` (actualiza `sounds.js` y `sw.js`).
- **Archivo nuevo en `www/`:** añadirlo a `ASSETS` en `sw.js`, subir `VERSION` y registrarlo en `scripts/check.js` si es código.
- **Nuevo ID en el HTML usado por JS:** `check.js` verifica que todo `$('id')` exista en `index.html`.

## 7. Trampas conocidas (léelo antes de editar)
- El service worker sirve **primero la red** para código y **primero la caché** para sonidos e iconos; si al probar «no se ven los cambios», recarga forzada o sube `VERSION` en `sw.js`.
- El audio del navegador solo arranca tras un gesto del usuario (`resumeCtx`).
- En Reacción, `tickReact()` mantiene el reloj detenido mientras se espera el rojo moviendo `deadline`; no leas `deadline` como fijo en ese modo.
- Los IDs nuevos de la tienda/inventario (`tab-*`, `panel-*`, `skin-*`, `inv-*`) los verifica `check.js`; si renombras uno en el HTML, cámbialo también en `game.js`.
- `sounds.js` y la lista de sonidos de `sw.js` se **generan**: no los edites a mano (salvo los `label`).
- Derechos de autor: muchos sonidos son de juegos de terceros. Vale para uso personal; **sustituirlos antes de publicar en tiendas** (ver README).
- Antes de publicar: cambiar `appId` (`com.tuempresa.paresdecolor`) en `capacitor.config.json` y `package.json`.

## 8. Registro de cambios
Añade una línea por cambio (más reciente arriba): `AAAA-MM-DD · qué cambió · archivos`.
- 2026-12-07 · **Reacción + modo instantáneo:** casillas `#react-nolevel` / `#react-noclick` (claves `react-sin-nivel`, `react-sin-toque`; solo visibles y activas en Reacción con instantáneo) para quitar el sonido de nivel completo y el de toque (`reactOptsOn()`). No afectan al sonido de récord/derrota. `VERSION` del sw → pares-v16 · `www/index.html`, `www/game.js`, `www/sw.js`
- 2026-12-07 · **Bono por tiempo mínimo bajo:** por cada segundo que el «Tiempo mínimo» esté por debajo de `MIN_REF_S` (8 s) cada recompensa de monedas suma `MIN_BONUS_COINS` (2) más (`minBonusCoins()`, se suma después de los multiplicadores; se muestra en el texto del ajuste). **Modo instantáneo:** el aviso «¡Tiempo límite!» vuelve a detener el juego, ahora con **cuenta regresiva** de `LIMIT_COUNT_S` (3) s en `#ov-count` (sin instantáneo sigue el aviso fijo de 2 s sin cuenta); se eliminó el cartel flotante `#limit-toast`. `VERSION` del sw → pares-v15 · `www/index.html`, `www/game.js`, `www/styles.css`, `www/sw.js`
- 2026-12-07 · **Reacción:** opción «Un error» (`errModeReact`, clave `penalizacion-reaccion`; sin «Penalización», «Normal» = −1,5 s como siempre): tocar verde o adelantarse termina la partida (`reactPenaltyHit`), ×1,5 recompensas. En **modo instantáneo** el aviso «¡Tiempo límite!» sale como cartel flotante (`#limit-toast`, `showLimitToast()`) sin detener el juego. `VERSION` del sw → pares-v14 · `www/index.html`, `www/game.js`, `www/styles.css`, `www/sw.js`
- 2026-12-07 · **Dos colores:** el error de «Al equivocarte» ahora es **tocar dos veces el mismo bloque** en un nivel (`tile.dataset.tapped`); ya no cuenta alejarse de la solución. **Modo instantáneo** (`#instant`, clave `instantaneo`, `instantOn()`): sin pausa entre niveles (`LEVEL_PAUSE_MS`), sin aviso «Tiempo límite» y, en Reacción, sin la espera aleatoria antes del rojo; no aplica a Zen. `VERSION` del sw → pares-v13 · `www/index.html`, `www/game.js`, `www/sw.js`
- 2026-12-07 · **«Al equivocarte»** en Pares y Dos colores (`#err-opts`, clave `penalizacion`, `errMode`, `applyMistake()`): *Penalización* = −2 s por error y ×1,2 recompensas; *Un error* (instakill) = `gameOver('error')` al primer error y ×1,5. El multiplicador se combina con el de la dificultad en `rewardForLevel()`. En Pares el error es juntar dos colores distintos; en Dos colores, (cambiado después) tocar dos veces el mismo bloque. Reacción y Zen no lo usan. `VERSION` del sw → pares-v12 · `www/index.html`, `www/game.js`, `www/sw.js`
- 2026-12-07 · **Insignias** por niveles completados en total (clave `niveles-total`): Bronce 100, Plata 200, Oro 500, Diamante 1000 y **Prestigio** por cada 1000 (con el nº de miles debajo). Botón «Insignias» en el menú (`#badges-dialog`) y animación de entrega con brillo dorado (`#award-dialog`) al terminar la partida o al volver al menú; `insignias-vistas` evita repetirla. Código en la sección «insignias» de `game.js`, `addLevelCount()` se llama desde `levelClear()`. Zen no suma. `VERSION` del sw → pares-v11 · `www/index.html`, `www/game.js`, `www/styles.css`, `www/sw.js`
- 2026-12-07 · **Dos colores:** casilla «Sonido de toque» (`#two-sound`, clave `dos-sonido`, `twoSound`) para quitar el sonido al tocar; **confirmación al volver al menú** en todos los modos (`#confirm-dialog`, `askMenu()`; pausa el reloj mientras se decide; no pregunta si la partida ya terminó). El botón Atrás de Android también la usa. `VERSION` del sw → pares-v10 · `www/index.html`, `www/game.js`, `www/styles.css`, `www/sw.js`
- 2026-12-07 · En **Fácil y Normal** el cuadrado verde se ve **beige** (`BEIGE`, `tileHex()`; Extremo sigue verde; la lógica sigue usando 'verde'). Reacción conserva el verde. Las **figuras** dentro de los cuadrados se quitan **solo en Extremo** (`.board[data-diff="extremo"] .glyph {display:none}`). `VERSION` del sw → pares-v9 · `www/game.js`, `www/styles.css`, `www/sw.js`
- 2026-12-07 · Añadido flujo de GitHub Actions para compilar el APK de Android en la nube (NO probado: el entorno donde se creó no tenía Android SDK ni red; si falla, revisar versiones de Node/JDK/capacitor-assets) · `.github/workflows/apk.yml`, `README.md`
- 2026-12-07 · **Tienda: skin «Personalizado»** (60 diamantes + 200 monedas): creador con nombre, 12 imágenes y vista previa; skins solo en el dispositivo; varias acumulables; nueva pestaña **Inventario** (y botón en el menú) para equipar; la skin sustituye color y forma en todos los modos. Añadidos `applySkin()`, `skinImgs`, `.skinned`, paneles `#panel-shop/#panel-create/#panel-inv` · `www/index.html`, `www/game.js`, `www/styles.css`
- 2026-12-07 · Reacción: el «Tiempo mínimo» se puede bajar hasta **1 s** (en los demás modos sigue desde 3 s). Valor guardado por modo (`minimo-reaccion`). Añadidos `minKey()`, `minFloor()`, `loadMin()`, `syncMinSlider()` · `www/game.js`
- 2026-12-07 · Zen: opción **«Cambio lento»** (desvanecido lento de cada cuadrado + fondo del tablero que cambia de color con calma). Añadidos `#zen-opts`/`#zen-slow`, `zenIsSlow()`, `ZEN_SLOW_KEY`, clases `.zen-slow`/`.zen-fade`; los `layout*` reinician el fondo del tablero · `www/index.html`, `www/game.js`, `www/styles.css`
- 2026-12-07 · Nuevo modo **Zen** (dos colores que se alternan con cada toque y su sonido; sin tiempo, puntos ni derrota). Añadidos `isZen()`, `fastTap()`, `buildZenBoard()`, `onZenTile()`, animación `.tile.zen-pop` · `www/game.js`, `www/modes.js`, `www/styles.css`
- 2026-12-07 · **Revertido** el tiempo fijo de 1 s del modo Reacción: vuelve a ser configurable (tiempo base, bajada por nivel y «Tiempo mínimo» como en los demás modos). Eliminados `REACT_TIME_S` y `atMinTime()` · `www/game.js`, `www/modes.js`
- 2026-12-07 · (Anulado por el cambio de arriba) Modo Reacción con tiempo fijo de 1 s.
- 2026-12-07 · Creado este archivo de contexto · `CONTEXTO_IA.md`, `README.md`, `www/game.js` (comentario inicial)
