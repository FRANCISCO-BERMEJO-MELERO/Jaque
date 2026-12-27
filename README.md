# Jaque

Ajedrez en escenarios 3D, para dos en el mismo dispositivo o contra la máquina. Las partidas se guardan solas y se pueden retomar o repetir. Funciona en el navegador, sin servidor, sin cuentas y sin conexión.

![Una partida entre dos en las ruinas de la selva](docs/capturas/partida.jpg)

## Arrancar

Requiere Node 22.18 o posterior y un navegador con WebGL 2. La primera instalación descarga unos 200 MB, casi todo Stockfish.

```sh
npm install
npm run dev         # abre la dirección que aparece
```

Para abrirla en el móvil, con los dos aparatos en la misma wifi: `npm run dev -- --host`.

| Orden | Qué hace |
| --- | --- |
| `npm test` | Pasa las pruebas |
| `npm run typecheck` | Comprueba los tipos |
| `npm run build` | Compila la web en `dist/` |
| `npm run preview` | Sirve lo compilado; así se prueba el uso sin conexión |
| `npm run figures` | Vuelve a dibujar las figuras pequeñas de la interfaz |

## Documentación

- [Cómo se usa](docs/uso.md): modos de juego, controles, cámara y personalización.
- [Cómo está hecho](docs/arquitectura.md): módulos, recorrido de una jugada, guardado y problemas conocidos.
- [Cómo ampliar los escenarios](docs/escenarios.md): añadir escenarios, losetas, figuras, luces y efectos.
- [El proyecto](PROYECTO.md): decisiones, diseño y lo que falta por hacer.
- [Normas de trabajo](CLAUDE.md): código, pruebas, commits y ramas.

## Licencia

[GPLv3](LICENSE). La aplicación compilada incluye [Stockfish](https://stockfishchess.org/), también con licencia GPLv3.
