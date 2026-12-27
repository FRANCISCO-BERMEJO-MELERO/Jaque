# Jaque: documento del proyecto

Jaque es una aplicación web para practicar ajedrez contra la máquina y aprender de los propios errores. La usará una sola persona, Fran, que ya sabe mover las piezas.

**Cómo leerlo.** Todo es diseño vigente. Lo que lleva la marca **[sin confirmar]** es una propuesta que Fran no ha aprobado: hay que preguntarle antes de construirlo.

## 1. Decisiones de Fran

- Todo funciona en local y sin coste: sin servidor, sin cuentas y sin API de pago. Esto descarta usar Claude dentro de la aplicación.
- Es para uso personal, con el repositorio público y licencia GPLv3.
- Tiene que estar igual de cuidada en el móvil y en el ordenador.
- No hacen falta lecciones de cómo se mueven las piezas.
- Stockfish es lo único ajeno que se ejecuta en la aplicación, y solo para lo que recoge este documento: rival, pistas y juzgar las jugadas. Todo lo demás lo hacemos nosotros, incluidos la interfaz y el tablero.
- Stockfish es provisional: en el futuro se quitará del todo y lo sustituirá un motor propio (sección 9).
- Se puede jugar entre dos en el mismo dispositivo, con cambios de cámara de cine.
- El tablero son escenarios 3D al estilo de los de TFT. Escenario, losetas, figuras, luz y efectos se eligen en «Personalización».
- Quiere una sección con todas las aperturas, para verlas, estudiarlas y practicarlas.
- Quiere una sección con todas sus partidas, para repetirlas jugada a jugada.

## 2. Funcionalidades por bloques

Cada bloque se termina, se prueba y se usa antes de empezar el siguiente. El reparto de los bloques 2 y 3 es una propuesta **[sin confirmar]**.

### Bloque 1: jugar y guardar

- Tablero cómodo con el dedo y con el ratón, con las jugadas legales marcadas.
- Dos jugadores en el mismo dispositivo.
- Stockfish como rival, con cinco niveles.
- Pistas, deshacer y abandonar.
- Partidas que se guardan solas y se pueden retomar.
- Lista de partidas y reproductor jugada a jugada, con «jugar desde aquí».

### Bloque 2: aprender

- Repaso de la partida: los dos o tres errores que más costaron, explicados.
- Ejercicios creados a partir de los propios fallos.
- Aperturas: ver, estudiar y practicar.

### Bloque 3: completar

- Finales básicos.
- Progreso.
- Exportar e importar las partidas.

### Más adelante

- Motor propio en lugar de Stockfish, también para el repaso (sección 9).

### Fuera

Juego en línea, clasificaciones y logros.

## 3. Lo que ya está hecho

El código de `src/` y `test/` está probado. Stockfish es la única dependencia de ejecución. `npm run dev` arranca la aplicación.

### Reglas: `src/rules/index.ts`

| Función | Para qué sirve |
| --- | --- |
| `new Game(fen?)` | Partida nueva, desde la posición inicial o desde cualquier otra |
| `game.play(move)`, `game.undo()` | Jugar y deshacer; una jugada ilegal lanza un error |
| `game.status` | En juego, jaque mate o tablas, con el motivo |
| `game.notation('es')` | Las jugadas en notación española (`Cf3`) |
| `Game.replay(sans, fen?)` | Reconstruye una partida a partir de sus jugadas en notación inglesa |
| `legalMoves(position, from?)` | Jugadas legales, para marcarlas en el tablero |
| `parseFen`, `formatFen` | Leer y escribir posiciones |
| `parseSan`, `toSan`, `parseUci`, `toUci` | Notación habitual y la que entiende Stockfish |
| `parsePgn`, `formatPgn` | Leer y escribir una partida en PGN |
| `positionKey(position)` | Clave que no depende del orden de jugadas, para reconocer aperturas |

Detalles que conviene saber:

- Las posiciones son inmutables. Las casillas van de 0 (a1) a 63 (h8).
- Se guarda en notación inglesa, que es la del PGN, y se muestra en española. `parseSan` solo lee la inglesa.
- La triple repetición y las 50 jugadas terminan la partida sin que nadie las reclame. `Game.replay` y `parsePgn` sí permiten continuar, porque hay partidas reales que lo hacen.

Comprobado: recuentos de jugadas publicados en seis posiciones, comparación con la biblioteca chess.js en unas 41.000 posiciones y las 3865 líneas del catálogo de aperturas de Lichess.

### Motor: `src/engine/stockfish.ts`

`new Stockfish(createWorker).analyse(petición, señal?)` devuelve las mejores jugadas con su valoración, desde el punto de vista de quien mueve. Atiende las peticiones de una en una y se cancela con un `AbortSignal`. Los cinco niveles, la pista y la cancelación funcionan en Chromium de escritorio, con `new Worker('stockfish/stockfish-19-lite-single.js')`. Falta probarlo en Safari y en un móvil.

### Rival: `src/engine/rival.ts`

`rivalMove(motor, nivel, posición, señal?)` devuelve la respuesta del rival y `hint(motor, posición, señal?)`, la mejor jugada. `LEVELS` contiene los nombres y los ajustes de cada nivel.

### Escenario: `src/scene/`

Motor 3D propio sobre WebGL 2, sin bibliotecas. No sabe nada de partidas: `src/ui/` le dice qué enseñar.

- `stage.ts`: el tablero jugable. `set` coloca una posición, `play` anima una jugada, `go` pasa a otra posición sin efectos (deshacer y repetir), `sit` sienta la cámara detrás de un color y `finish` anima el mate. Se maneja con ratón, dedo o teclado (flechas, Intro y Escape).
- `renderer.ts` y `shaders.ts`: el dibujado, con sombras, agua, partículas y resplandor. Si el dispositivo no llega, baja la resolución.
- `arenas.ts`: los 14 escenarios y los juegos de losetas, figuras y luces. `props.ts` tiene los objetos de decorado, y `builder.ts`, las formas con las que se hacen.
- `effects.ts`: los nombres de los efectos y de los modos de cámara.
- `origins.ts`: de dónde sale cada figura entre dos posiciones.

Ocho escenarios van con una apertura y aparecen al jugarla: Española, Italiana, Siciliana, Francesa, Caro-Kann, Gambito de dama, Escandinava e India de rey. Los otros seis son libres.

**Cámara.** En «De cine» se acerca a cámara lenta en capturas, coronaciones, jaques y mates; entre dos jugadores cruza el tablero en cada turno. Tocar durante un plano lo pasa deprisa. También puede limitarse a girar o quedarse quieta. Si el dispositivo pide menos movimiento, no se anima nada.

El decorado alto nunca va pegado al tablero, porque se mira desde los dos lados.

### Partidas: `src/games/`

`record.ts` define qué se guarda y calcula el resultado y cuántas jugadas retira «Deshacer». `store.ts` las guarda en IndexedDB.

### Interfaz: `src/ui/`

- `main.ts`: el menú, la partida, la repetición y la lista de partidas.
- `settings.ts`: la personalización, que se recuerda en el dispositivo.
- `openings.ts`: reconoce la apertura de cada escenario, aunque se llegue con otro orden.

### Archivos preparados

- `tools/prepare.ts` se ejecuta antes de `dev` y `build`. Deja en `public/` las figuras en malla y Stockfish con su licencia, fuera del control de versiones.
- `tools/sculptures.ts` tiene la forma de las figuras. `npm run figures` genera con ella los dibujos de `src/ui/figures/`, para las capturas y la coronación.
- `vite.config.ts` escribe el service worker con la lista de archivos.

Comprobado en Chrome de escritorio: partidas entre dos y contra los cinco niveles, retomar tras recargar, repetir, uso sin conexión, dedo simulado y tamaños de 320 a 1920 píxeles. **Falta probarlo en un móvil real y en Safari.**

## 4. Decisiones técnicas

- **TypeScript con Vite.** Vite solo se usa para desarrollar y compilar. La interfaz es propia, sobre las API del navegador, sin Preact ni otra biblioteca.
- **Tablero:** propio y en 3D, sin chessground ni three.js.
- **Almacenamiento:** IndexedDB, en el navegador de cada dispositivo.
- **Sin conexión:** web instalable en el móvil, con manifiesto y service worker.

### Stockfish en el navegador

- Se usa el paquete de npm `stockfish`, versión 19, en su variante ligera de un solo hilo: `bin/stockfish-19-lite-single.js` y su `.wasm`.
- Pesa 1,9 MB, o 1,2 MB comprimida. La versión completa ronda los 94 MB y no compensa.
- El `.js` busca el `.wasm` a su lado. Lo más sencillo es copiar los dos a `public/stockfish/` al compilar, fuera del control de versiones, junto con el texto de su licencia (`Copying.txt`).
- La variante de un hilo funciona en cualquier alojamiento estático. Las de varios hilos exigen cabeceras especiales en el servidor.
- Necesita iOS 16 o posterior en iPhone.
- Una sola copia de Stockfish sirve para jugar, dar pistas y repasar.

### Licencia

Todo el proyecto se publica con GPLv3, igual que Stockfish. El texto está en [LICENSE](LICENSE). Al desplegar la web habrá que incluirlo y dar acceso al código fuente, también al de Stockfish.

## 5. Bloque 1 en detalle

### El rival

Stockfish trae su propio limitador, pero su mínimo es de 1320 puntos Elo, demasiado para quien empieza. Por eso Stockfish valora todas las jugadas y nuestro código elige una: cuanto más pierde respecto a la mejor, menos probable es.

| Nivel | Cómo juega | Contra el nivel anterior |
| --- | --- | --- |
| 1. Principiante | Se deja piezas a menudo | — |
| 2. Aficionado | Se le escapan amenazas | 259 de 284 (91 %) |
| 3. Club | Falla de vez en cuando | 118 de 146 (81 %) |
| 4. Fuerte | Comete pocos errores | 63,5 de 69 (92 %) |
| 5. Máximo | Casi imposible de ganar | 14 de 14 |

La última columna son los puntos conseguidos en partidas entre niveles. Los saltos aún son grandes, sobre todo hacia el 5, y no dicen cómo se sentirán contra una persona. Se ajustan en `LEVELS` jugando: el nivel adecuado es el que Fran gana más o menos la mitad de las veces.

- Del nivel 2 en adelante, el rival no deja pasar un mate en una.
- Los niveles no muestran puntuación Elo, porque no está medida.
- El rival espera al menos 0,7 segundos, y a que la cámara termine, para que se vea la jugada.

### El tablero

- Se juega tocando origen y destino, o arrastrando.
- Al coronar se pregunta la pieza.
- Se marcan la última jugada, el jaque y las casillas de destino.
- Se ven las piezas capturadas y la lista de jugadas en notación española.
- Se puede girar un poco la vista arrastrando fuera de las figuras, o mirar desde arriba.
- Entre dos: nombres, tablas de mutuo acuerdo, marcador de la sesión y revancha con los colores cambiados.
- La pista va en dos pasos: primero señala la pieza y después la jugada.
- Deshacer retira también la respuesta del rival.
- Si el rival está pensando y se deshace o se sale de la partida, su búsqueda se cancela.

### Las partidas

- Se guardan jugada a jugada: cerrar la aplicación a media partida no pierde nada.
- De cada una se guarda: identificador, fecha, modo, nombres, color, nivel, posición inicial, jugadas, tiempo de cada jugada y resultado con su motivo.
- La lista muestra fecha, color, nivel, resultado y número de jugadas. Las que están a medias aparecen arriba. Se pueden borrar.
- El reproductor va adelante, atrás, al principio y al final; con las flechas del teclado en el ordenador, o tocando una jugada.
- «Jugar desde aquí» abre una partida nueva desde esa posición y no modifica la original.
- La aplicación pide almacenamiento persistente al navegador. Safari borra los datos de las webs que pasan siete días de navegación sin usarse; instalarla en la pantalla de inicio reduce ese riesgo.
- El móvil y el ordenador tienen listas distintas, porque no hay servidor. Se unirán con la copia del bloque 3.

### Se da por terminado cuando

1. Se puede jugar una partida completa contra cada nivel, en móvil y en ordenador.
2. Recargar la página a media partida la deja donde estaba.
3. Una partida con enroques, captura al paso y coronación se repite entera.
4. Funciona sin conexión después de la primera visita.
5. Pasan las pruebas y la comprobación de tipos.

## 6. Bloque 2: repaso de errores

Es preferible que el repaso calle a que corrija mal una jugada buena.

1. Stockfish analiza cada jugada de Fran y la compara con la mejor.
2. La diferencia se convierte en probabilidad de ganar: `100 / (1 + exp(-0,00368208 × centésimas de peón))`.
3. Si la caída es de 20 puntos o más, se repite el análisis con cuatro veces más tiempo.
4. Solo se señala si los dos análisis coinciden. Si no, queda como «dudoso», sin explicación.
5. Se enseñan los dos o tres errores que más costaron, con la jugada que los castiga y la alternativa.

Con 0,4 segundos por análisis, una partida de 40 jugadas tardaría algo más de medio minuto. El resultado se guarda con la partida. En una prueba con 240 jugadas simuladas, sin el paso 3, Stockfish ligero detectó 24 de 35 errores graves y no tachó de grave ninguna de las 151 jugadas buenas. El árbitro fue la versión completa de Stockfish, así que la prueba le favorece.

**Explicaciones con reglas propias [sin confirmar].** Solo motivos que se puedan comprobar en el tablero: pieza sin defensa, mate permitido o desaprovechado, ataque doble, clavada, captura desfavorable y rey expuesto. Si ninguno encaja, se muestra la mejor jugada sin inventar una razón.

El reproductor permitirá saltar entre errores, ver una gráfica de la partida y reintentar la jugada fallada. Los ejercicios saldrán de esos mismos errores.

**Se da por terminado cuando** se señalan como graves menos del 1 % de las jugadas buenas, y cada explicación es cierta en una colección de posiciones revisadas a mano.

## 7. Bloque 2: aperturas

### El catálogo

Es el [catálogo abierto de Lichess](https://github.com/lichess-org/chess-openings), de dominio público (CC0): 3865 líneas en 149 familias, unos 50 KB comprimido.

- No explica nada: las explicaciones hay que escribirlas.
- Incluye aperturas malas. Stockfish las valora una vez, al preparar la aplicación, y las malas llevan la etiqueta «dudosa».
- Los nombres están en inglés. Se traducen las 149 familias, y el buscador acepta los dos idiomas.

### Tres modos

- **Ver:** un tablero con las continuaciones que tienen nombre, búsqueda y filtros.
- **Estudiar:** fichas con la idea, el plan de cada bando, los errores típicos y entre 5 y 10 líneas.
- **Practicar:** guiada con una flecha, de memoria, o seguir jugando contra el rival al acabar la línea.

Ver y practicar cubren todo el catálogo. Estudiar, solo las aperturas con ficha.

**Repertorio inicial de fichas [sin confirmar]:** Italiana, defensa con 1… e5 y gambito de dama rehusado, más fichas breves contra la Siciliana, la Francesa y la Caro-Kann.

**Repaso espaciado [sin confirmar]:** las líneas acertadas vuelven a los 1, 3, 7 y 21 días. Si se falla una, vuelve al primer plazo. Solo entran las que Fran añada.

### Salirse de la línea no es equivocarse

| Jugada | Qué dice la aplicación |
| --- | --- |
| Lleva a otra apertura del catálogo | «Eso es otra apertura», con su nombre, y deja seguir por ella |
| No está, pero Stockfish la ve bien | «Es jugable, aunque no es la línea que practicas» |
| Stockfish la ve mala | Enseña la respuesta que la castiga y deja repetir |

Cada partida guardada indicará qué apertura se jugó y en qué jugada se salió de ella.

**Se da por terminado cuando** se reconocen las 3865 líneas, también con otro orden de jugadas, y ninguna jugada que Stockfish vea bien se señala como error.

## 8. Bloque 3

- **Finales básicos y progreso:** sin diseñar todavía.
- **Exportar:** una partida o todas en PGN, el formato de Lichess y Chess.com.
- **Copia entre dispositivos:** se exporta un archivo en uno, se importa en el otro y se juntan las dos listas. Importar dos veces no duplica partidas.

## 9. Más adelante: motor propio

Sustituirá a Stockfish en todo: rival, pistas y repaso. Al terminar, Stockfish se retira del proyecto. Para que el cambio sea sencillo, el resto del código no debe depender de detalles de Stockfish: todo lo suyo se queda en `src/engine/`.

El repaso es lo más exigente, así que Stockfish no se quita hasta que el motor propio cumpla el criterio de la sección 6. Un prototipo en JavaScript recorrió unos 2 millones de posiciones por segundo en un servidor. En la prueba de la sección 6 detectó 16 de 35 errores graves: lo que hay que mejorar es cómo valora la posición, sobre todo la seguridad del rey.

## 10. Preguntas abiertas

1. ¿Encaja el repertorio inicial de aperturas?
2. Fran pidió «una sección donde pueda ver todas las partidas que he hecho, las…» y el mensaje se cortó. ¿Qué más quería ahí?
3. ¿Dónde se desplegará? Hace falta una dirección con HTTPS para instalarla en el móvil. Conviene elegir un alojamiento gratuito al acabar el bloque 1.
