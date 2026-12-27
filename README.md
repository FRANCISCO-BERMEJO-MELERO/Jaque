# Jaque

Ajedrez en escenarios 3D, para dos en el mismo dispositivo o contra la máquina. Las partidas se guardan solas y se pueden retomar o repetir. Funciona en el navegador, sin servidor y sin conexión.

Requiere Node 22.18 o posterior. La primera instalación descarga unos 200 MB, casi todo Stockfish.

```sh
npm install
npm run dev         # abre la dirección que aparece
npm test
npm run typecheck
```

Para abrirla en el móvil, con los dos aparatos en la misma wifi: `npm run dev -- --host`.

El diseño completo está en [PROYECTO.md](PROYECTO.md).

## Licencia

[GPLv3](LICENSE).
