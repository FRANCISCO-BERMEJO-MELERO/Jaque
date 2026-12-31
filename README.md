# Jaque

**Ajedrez para jugar y para aprender de tus propios errores.** Contra la máquina o entre dos, en el navegador, sin cuentas, sin anuncios y sin conexión.

### [Jugar en jaque.franbermejo.dev](https://jaque.franbermejo.dev)

[![El menú: una mitad blanca para jugar y otra negra para aprender](docs/capturas/menu.jpg)](https://jaque.franbermejo.dev)

El color dice dónde estás: **blanco** para jugar, **negro** para aprender y **rojo** para lo tuyo.

## Jugar

![Una partida contra la máquina, con cada jugador en su mitad](docs/capturas/partida.jpg)

- **Contra la máquina,** en cinco niveles, del que se deja piezas al casi imposible de ganar. Con pistas, deshacer y, si quieres, una nota en cada jugada.
- **Entre dos** en el mismo dispositivo: el tablero gira hacia quien mueve.
- **Todo se guarda solo,** jugada a jugada. Puedes retomar una partida, repetirla, seguir desde cualquier posición o exportarla en PGN.

## Aprender

| | |
| --- | --- |
| ![El repaso de una partida señala un error grave y su castigo](docs/capturas/repaso.jpg) | ![El curso es un tablero con un capítulo en cada casilla](docs/capturas/curso.jpg) |
| **Repaso.** Al acabar, cada jugada recibe su nota. Los errores se explican solo con motivos que se ven en el tablero, y se convierten en ejercicios. | **Curso.** Un tablero de 64 capítulos, desde cómo se mueve el peón hasta los finales de torres. Cada columna es un tema, y su peón avanza contigo hasta coronar. |
| ![El camino de los retos, con el rey en el que toca](docs/capturas/retos.jpg) | ![La ficha de la apertura italiana](docs/capturas/aperturas.jpg) |
| **Retos.** 120 problemas en seis mundos, del mate en una al mate en tres, con hasta tres estrellas en cada uno. | **Aperturas.** 125 aperturas con sus 3865 líneas para ver y practicar, 16 fichas explicadas y un repaso que vuelve cuando toca. |

También hay finales básicos y una página de progreso. Todo está explicado en [cómo se usa](docs/uso.md).

## En el móvil

<p>
  <img src="docs/capturas/movil.jpg" width="24%" alt="El menú en el móvil" />
  <img src="docs/capturas/movil-partida.jpg" width="24%" alt="Una partida en el móvil" />
  <img src="docs/capturas/movil-curso.jpg" width="24%" alt="El curso en el móvil" />
  <img src="docs/capturas/movil-retos.jpg" width="24%" alt="Los retos en el móvil" />
</p>

Ábrela en el navegador y añádela a la pantalla de inicio: después de la primera visita funciona sin conexión. En iPhone necesita iOS 16 o posterior.

**Tus partidas no salen de tu dispositivo.** No hay servidor que las reciba. Para llevarlas a otro, guarda una copia en «Mis partidas» e impórtala allí.

## Cómo está hecho

TypeScript sin bibliotecas de interfaz: las reglas, el tablero, las figuras, las animaciones y las pantallas están escritas aquí. Lo único ajeno que se ejecuta es [Stockfish](https://stockfishchess.org/), que hace de rival y de árbitro dentro del propio navegador.

Requiere Node 22.18 o posterior. La primera instalación descarga unos 200 MB, casi todo Stockfish.

```sh
git clone https://github.com/FRANCISCO-BERMEJO-MELERO/Jaque.git
cd Jaque
npm install
npm run dev         # abre la dirección que aparece
```

| Orden | Qué hace |
| --- | --- |
| `npm run dev -- --host` | Permite abrirla en el móvil, con los dos aparatos en la misma wifi |
| `npm test` | Pasa las pruebas |
| `npm run typecheck` | Comprueba los tipos |
| `npm run build` | Compila la web en `dist/` |
| `npm run preview` | Sirve lo compilado; así se prueba el uso sin conexión |

Para saber más:

- [Arquitectura](docs/arquitectura.md): módulos, recorrido de una jugada, guardado y problemas conocidos.
- [El proyecto](PROYECTO.md): decisiones, diseño y lo que falta por hacer.
- [Normas de trabajo](CLAUDE.md): código, pruebas, commits y ramas.

La primera versión tenía el tablero y los menús en 3D. Se conserva en la etiqueta [`con-3d`](https://github.com/FRANCISCO-BERMEJO-MELERO/Jaque/tree/con-3d).

## Licencia y agradecimientos

Jaque se publica con licencia [GPLv3](LICENSE).

- [Stockfish](https://stockfishchess.org/), en la versión para navegador de [stockfish.js](https://github.com/nmrugg/stockfish.js), con licencia GPLv3.
- Los [problemas](https://database.lichess.org/#puzzles) y el [catálogo de aperturas](https://github.com/lichess-org/chess-openings) de Lichess, de dominio público (CC0).
- La tipografía [Barlow](https://github.com/jpt/barlow), con licencia OFL.
