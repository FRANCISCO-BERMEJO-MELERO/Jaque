/**
 * Ilustraciones del menú: una escena por opción, montada con las figuras y los escenarios del juego.
 * Se abre con Vite en /tools/covers/ y ofrece las imágenes para guardarlas en src/ui/covers/. No llega a la aplicación.
 */
import { ARENAS } from '../../src/scene/arenas.ts';
import type { ArenaName, FigureName, HourName, Kit, TileName } from '../../src/scene/arenas.ts';
import { KIND } from '../../src/scene/builder.ts';
import type { Builder } from '../../src/scene/builder.ts';
import { rgb } from '../../src/scene/math.ts';
import type { Pose, Vec } from '../../src/scene/math.ts';
import { Renderer } from '../../src/scene/renderer.ts';
import type { Solid } from '../../src/scene/renderer.ts';

interface Shot { readonly yaw: number; readonly pitch: number; readonly zoom: number; readonly x: number; readonly z: number;
  /** Cuánto se aparta lo importante hacia la derecha, y qué parte de la imagen se recorta por arriba. */
  readonly side: number; readonly cut: number }
interface World { readonly arena: ArenaName; readonly hour?: HourName; readonly figures?: FigureName; readonly tiles?: TileName }
interface Cover extends World {
  readonly wide: Shot;
  readonly tall: Shot;
  readonly solids: readonly Solid[];
  readonly props?: (b: Builder, kit: Kit) => void;
  /** Mundos entre los que se reparte la imagen, en franjas inclinadas. */
  readonly slices?: readonly World[];
}

const C = rgb;
const GOLD = C('#e0a53a');
const WOOD = C('#7a4a2a');
const shot = (yaw: number, pitch: number, zoom: number, x: number, z: number, side = 0, cut = 0.08): Shot => ({ yaw, pitch, zoom, x, z, side, cut });
/** Figura en unas coordenadas del tablero: la casilla e4 está en (0,5; 0,5). */
const at = (kind: string, color: 'w' | 'b', x: number, z: number, more: Pose = {}): Solid => ({ kind, color, place: { x, z, ry: color === 'w' ? 0 : Math.PI, ...more } });
/** Figura caída de lado. */
const fallen = (kind: string, color: 'w' | 'b', x: number, z: number, turn: number): Solid => at(kind, color, x, z, { y: 0.25, ry: turn, rz: Math.PI / 2 + 0.16 });
const ranks = (): Solid[] => [...'rnbqkbnr'].flatMap((kind, i) => [
  at(kind, 'w', i - 3.5, 3.5), at('p', 'w', i - 3.5, 2.5), at(kind, 'b', i - 3.5, -3.5), at('p', 'b', i - 3.5, -2.5),
]);

function target(b: Builder, size: number, arrows: readonly (readonly [number, number])[]): void {
  for (const s of [-1, 1]) b.at({ x: s * size * 0.55, z: -0.15, rz: s * 0.16 }, () => b.box(0.12, size * 2.1, 0.12, WOOD, { kind: KIND.planks }));
  b.at({ y: size * 1.35, rx: Math.PI / 2 - 0.1 }, () => {
    const rings: readonly Vec[] = [C('#f6efe0'), C('#c62f22'), C('#f6efe0'), C('#c62f22'), C('#ffcb3d')];
    rings.forEach((color, i) => b.at({ y: i * 0.025 }, () => b.lathe([[0, 0], [size * (1 - i * 0.2), 0], [size * (1 - i * 0.2), 0.14], [0, 0.14]], color, { flat: true }, 28)));
    for (const [x, z] of arrows) b.at({ x: x * size, z: z * size, y: 0.15, rx: 0.3, rz: 0.45 + x * 0.4 }, () => {
      b.cone(0.03, 1.2, C('#e9d3a4'), {}, 6, 0.022);
      for (const turn of [0, Math.PI / 2]) b.at({ y: 0.95, ry: turn }, () => b.box(0.28, 0.32, 0.02, C('#2456a8')));
    });
  });
}

/** Libro abierto y tumbado, con las hojas combadas y renglones de anotación. */
function book(b: Builder, wide: number, long: number): void {
  b.at({ y: 0.01 }, () => b.box(wide * 2 + 0.3, 0.09, long + 0.3, C('#8c2418'), { gloss: 0.3 }));
  const lift = (u: number): number => 0.12 + 0.34 * Math.sin(Math.min(1, u * 1.25 + 0.12) * Math.PI) ** 0.8 * (1 - u * 0.45);
  for (const s of [-1, 1]) {
    const section = Array.from({ length: 15 }, (_, i): [number, number] => [s * (i / 14) * wide, lift(i / 14)]);
    b.grid([-long / 2, long / 2].map((z) => section.map(([x, y]): Vec => [x, y, z])), C('#f4e8cc'), {}, false, true);
    b.extrude([...section, [s * wide, 0.08], [0, 0.08]], long - 0.02, (_x, y) => (Math.floor(y * 60) % 2 ? C('#d9c79f') : C('#f0e3c4')));
    for (let line = 0; line < 11; line++) for (let word = 0; word < 3; word++) {
      const [u, width] = [0.2 + word * 0.25, 0.12 + b.between(0, 0.09)];
      const [y0, y1] = [lift(u), lift(u + width)];
      const z = -long / 2 + 0.5 + line * ((long - 1) / 10);
      b.grid([z - 0.045, z + 0.045].map((at): Vec[] => [[s * u * wide, y0 + 0.012, at], [s * (u + width) * wide, y1 + 0.012, at]]), word === 0 ? C('#a5271c') : C('#4a4030'), {}, false, true);
    }
  }
  b.at({ x: 0.1, y: 0.3, z: long / 2 }, () => b.box(0.24, 0.03, 1.1, C('#c62f22')));
}

function crown(b: Builder, size: number): void {
  b.lathe([[size, 0], [size * 1.08, 0], [size * 1.08, size * 0.4], [size, size * 0.4], [size, 0]], GOLD, { gloss: 1.6, glow: 0.5 }, 24);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.at({ x: Math.cos(a) * size * 1.04, z: Math.sin(a) * size * 1.04, y: size * 0.38 }, () => {
      b.cone(size * 0.3, size * 0.75, GOLD, { gloss: 1.6, glow: 0.5 }, 8);
      b.at({ y: size * 0.82 }, () => b.ball(size * 0.14, C('#fff2c8'), { gloss: 1.6, glow: 1 }));
    });
  }
}

function cup(b: Builder, size: number, color = GOLD): void {
  b.lathe([[0, 0], [0.5, 0], [0.5, 0.18], [0.16, 0.3], [0.12, 0.62], [0.42, 0.85], [0.6, 1.5], [0.52, 1.5], [0.35, 0.9], [0, 0.85]].map(([r, y]) => [r! * size, y! * size] as const), color, { gloss: 1.5, glow: 0.12 }, 20);
  for (const s of [-1, 1]) b.tube(Array.from({ length: 7 }, (_, i) => {
    const a = -1.2 + (i / 6) * 2.6;
    return [s * (0.52 + 0.3 * Math.cos(a)) * size, (1.12 + 0.28 * Math.sin(a)) * size, 0, 0.05 * size] as const;
  }), color, { gloss: 1.5, glow: 0.12 });
}

const SHELF = { wide: 7.2, step: 1.75, floor: 0.5 } as const;
/** Estantería con libros de partidas, copas y huecos para las figuras. */
function shelves(b: Builder): void {
  const { wide, step, floor } = SHELF;
  const dark = C('#54301b');
  b.at({ z: -0.62 }, () => b.box(wide, floor + step * 3 + 0.1, 0.12, C('#3a2114'), { kind: KIND.planks }));
  for (const s of [-1, 1]) b.at({ x: s * wide / 2 }, () => b.box(0.24, floor + step * 3 + 0.2, 1.4, dark, { kind: KIND.planks, gloss: 0.3 }));
  for (let i = 0; i <= 3; i++) b.at({ y: floor + i * step - 0.14 }, () => b.box(wide + (i === 3 ? 0.7 : 0), 0.14, i === 3 ? 1.6 : 1.4, i === 3 ? C('#7a4a2a') : dark, { kind: KIND.planks, gloss: 0.3 }));
  const covers = ['#a5271c', '#24507a', '#c99432', '#2f6b4a', '#5c2f6b', '#e4d5b0'].map(C);
  const row = (x: number, shelf: number, count: number): void => {
    for (let i = 0; i < count; i++) {
      const [w, h] = [b.between(0.16, 0.24), b.between(0.95, 1.3)];
      b.at({ x, y: floor + shelf * step, z: 0.05, rz: i === count - 1 ? -0.1 : 0 }, () => {
        const color = covers[Math.floor(b.between(0, 5.99))]!;
        b.box(w, h, 0.8, color, { gloss: 0.3 });
        for (const y of [0.16, h - 0.24]) b.at({ y, z: 0.4 }, () => b.box(w * 0.98, 0.06, 0.03, GOLD, { gloss: 1 }));
      });
      x += w + 0.03;
    }
  };
  row(-3.3, 2, 7); row(1.9, 2, 6); row(-0.6, 1, 6); row(-3.3, 0, 6); row(1.6, 0, 8);
  b.at({ x: 0.75, y: floor + 2 * step }, () => cup(b, 0.8));
  b.at({ x: -2.6, y: floor + step }, () => cup(b, 0.7, C('#c9ccd4')));
}
const shelved = (kind: string, color: 'w' | 'b', x: number, shelf: number): Solid =>
  at(kind, color, x, SHELF_Z + 0.25, { y: SHELF.floor + shelf * SHELF.step, ry: kind === 'n' ? -0.6 : 0, s: 0.92 });
const SHELF_Z = -1.6;

const STEPS = 5;
const stepAt = (i: number): { x: number; z: number; y: number } => ({ x: -2.7 + i * 1.4, z: 1.2 - i * 0.7, y: 0.45 + i * 0.62 });

export const COVERS: Readonly<Record<string, Cover>> = {
  // Dos caballos a punto de chocar, con los ejércitos detrás.
  jugar: {
    arena: 'patio', wide: shot(1.12, 0.2, 0.46, 0.5, 0, 0.9, 0.14), tall: shot(0.95, 0.24, 0.4, 0.5, 0, 0, 0.2),
    solids: [...ranks().filter(({ kind, place }) => !(kind === 'n' && place.x === 2.5) && !(kind === 'p' && (place.x === 0.5 || place.x === -0.5))),
      at('n', 'w', 0.5, 0.95, { y: 0.35, s: 1.35, rx: 0.3 }), at('n', 'b', 0.5, -0.95, { y: 0.35, s: 1.35, rx: 0.3 }), at('p', 'w', -0.5, 1.5), at('p', 'b', -0.5, -1.5)],
  },
  // Prácticas de tiro: un caballo salta sobre los peones hacia la dama.
  ejercicios: {
    arena: 'jardin', hour: 'tarde', wide: shot(0.34, 0.24, 0.6, 0.5, -0.6, 1.3, 0.04), tall: shot(0.3, 0.26, 0.52, 0.4, -0.4, 0, 0.12),
    solids: [at('n', 'w', 0.1, 1.1, { y: 1.15, s: 1.5, rx: -0.35, ry: -0.5 }), at('q', 'b', 1.7, -0.9, { s: 1.1 }), at('p', 'b', -0.6, 0.2), at('p', 'b', 0.6, 0.1), at('p', 'b', 1.7, 0.4), at('p', 'w', -1.6, 1.6)],
    props: (b) => {
      b.at({ x: -1.6, z: -1.9, ry: 0.25 }, () => target(b, 1.15, [[0.05, 0.02], [0.3, -0.25], [-0.15, 0.3]]));
      b.at({ x: 1.6, z: -2.9, ry: 0.1 }, () => target(b, 1.3, [[-0.05, 0.05], [0.12, -0.1]]));
      b.at({ x: 3.6, z: -1.6, ry: -0.1 }, () => target(b, 0.85, [[0.4, 0.2]]));
    },
  },
  // Las primeras jugadas salen de un libro.
  aperturas: {
    arena: 'toscana', hour: 'propia', wide: shot(0.4, 0.42, 0.6, 0.2, 0.2, 1.7, 0.09), tall: shot(0.35, 0.46, 0.6, 0, 0, 0, 0.14),
    solids: [at('p', 'w', 0.9, 0.5, { y: 0.4, s: 1.15 }), at('n', 'w', 1.9, 1.35, { y: 0.32, s: 1.15 }), at('b', 'w', -0.9, 1.35, { y: 0.4, s: 1.15 }), at('p', 'b', 0.9, -0.55, { y: 0.4, s: 1.15 }), at('n', 'b', -1.3, -1.2, { y: 0.4, s: 1.15 }),
      at('k', 'w', 0.5, 3.4), at('q', 'w', -0.5, 3.4), at('r', 'w', 3.5, 3.4), at('r', 'w', -3.5, 3.4), at('k', 'b', 0.5, -3.5), at('q', 'b', -0.5, -3.5), at('b', 'b', 1.5, -3.5), at('r', 'b', 3.5, -3.5), at('r', 'b', -3.5, -3.5)],
    props: (b) => b.at({ ry: 0 }, () => book(b, 3.1, 4.4)),
  },
  // Lo que queda tras la batalla: un peón a un paso de la corona.
  finales: {
    arena: 'castillo', hour: 'noche', wide: shot(0.42, 0.22, 0.46, 0.5, -0.2, 0.9, 0.08), tall: shot(0.4, 0.24, 0.46, 0.5, -0.3, 0, 0.18),
    solids: [at('p', 'w', 0.6, 0.6, { s: 1.35 }), at('k', 'w', -0.9, 1.3, { s: 1.15 }), at('k', 'b', 2.6, -1.9, { s: 1.15 }),
      fallen('r', 'b', -1.8, -0.6, 0.5), fallen('n', 'w', 2.4, 0.9, -0.6), fallen('b', 'b', -0.6, -2.5, 1.2), fallen('p', 'w', -2.9, 1.4, 2), fallen('p', 'b', 1.7, 2.2, 0.3), fallen('q', 'w', -3.0, -2.3, -0.4), fallen('p', 'b', 3.3, -0.4, 1.8)],
    props: (b) => {
      for (let i = 0; i < 3; i++) b.at({ x: 0.6, z: -1.25, y: i * 0.16 }, () => b.box(1.9 - i * 0.4, 0.16, 1.9 - i * 0.4, C('#6d6a78'), { kind: KIND.ashlar }));
      b.at({ x: 0.6, z: -1.25, y: 1.0, rz: 0.12 }, () => crown(b, 0.48));
      b.at({ x: 0.6, z: -1.25, y: 1.1 }, () => b.flame(0.5, [1, 0.7, 0.25]));
    },
  },
  // Lo jugado se guarda en una estantería.
  partidas: {
    arena: 'palacio', hour: 'noche', wide: shot(0.2, 0.14, 0.92, 0, -1.6, 2.6, 0.06), tall: shot(0.12, 0.14, 0.82, 0, -1.6, 0, 0.08),
    solids: [shelved('q', 'b', -0.5, 2), shelved('n', 'w', -1.35, 1), shelved('k', 'w', 1.5, 1), shelved('r', 'b', 2.6, 1), shelved('b', 'w', -1.2, 0), shelved('n', 'b', 0.2, 0),
      at('p', 'w', -2.4, 1.2, { s: 1.1 }), fallen('p', 'b', 1.9, 1.5, 0.7)],
    props: (b) => b.at({ z: SHELF_Z }, () => { shelves(b); b.at({ x: -2.6, y: 1.2, z: 2.4 }, () => b.flame(0.05, [1, 0.62, 0.25])); b.at({ x: 2.6, y: 2.4, z: 2.4 }, () => b.flame(0.05, [1, 0.62, 0.25])); }),
  },
  // De peón a dama, peldaño a peldaño.
  progreso: {
    arena: 'alpes', hour: 'tarde', wide: shot(0.12, 0.2, 0.8, 0.3, 0, 2.0, 0.04), tall: shot(0.1, 0.22, 0.82, 0.2, 0, 0, 0.08),
    solids: [...'pnbrq'].map((kind, i) => at(kind, 'w', stepAt(i).x, stepAt(i).z, { y: stepAt(i).y, s: 1.1, ry: kind === 'n' ? -1.2 : 0 })),
    props: (b) => {
      for (let i = 0; i < STEPS; i++) {
        const { x, y, z } = stepAt(i);
        b.at({ x, z }, () => b.box(1.42, y, 1.6, i % 2 ? C('#e9eef4') : C('#a9402f'), { gloss: 0.4 }, 0.05));
      }
      b.at({ x: 3.7, z: -2.2 }, () => {
        b.cone(0.05, 5.3, C('#e8e2d2'), {}, 8, 0.04);
        b.at({ x: 0.62, y: 4.6 }, () => b.extrude([[-0.6, -0.45], [0.75, -0.3], [0.45, 0.05], [0.75, 0.4], [-0.6, 0.5]], 0.05, C('#d2291f'), { glow: 0.12 }));
      });
    },
  },
  // La misma dama en cinco mundos.
  ajustes: {
    arena: 'patio', wide: shot(0.35, 0.22, 0.44, 0, 0.3, 0.8, 0.04), tall: shot(0.35, 0.24, 0.36, 0, 0.3, 0, 0.1),
    solids: [at('q', 'w', 0, 0.4, { s: 1.9 }), at('n', 'b', 2.3, -0.8, { s: 1.5 }), at('b', 'w', -2.2, -0.4, { s: 1.5 }), at('r', 'b', 3.4, 1.2, { s: 1.4 }), at('k', 'b', -1.1, -2.6, { s: 1.4 }), at('p', 'w', -1.5, 1.9, { s: 1.4 }), at('p', 'b', 1.4, 1.9, { s: 1.4 })],
    slices: [{ arena: 'patio', hour: 'tarde' }, { arena: 'cielo' }, { arena: 'cristal' }, { arena: 'etna' }, { arena: 'alpes' }],
  },
};

const canvas = document.querySelector('canvas')!;
const renderer = new Renderer(canvas, await (await fetch('/figures.bin')).arrayBuffer());
const plain = new Map(Object.entries(ARENAS).map(([name, { build }]) => [name, build]));

function world({ arena, hour = 'propia', figures, tiles }: World, props?: Cover['props']): void {
  const scene = ARENAS[arena] as { build: (kit: Kit) => void; figures: FigureName; tiles: TileName };
  scene.build = (kit) => {
    props?.(kit.b, kit);
    plain.get(arena)!(kit);
  };
  renderer.hour = hour;
  renderer.figures = figures ?? scene.figures;
  renderer.tiles = tiles ?? scene.tiles;
  renderer.setArena(arena, false);
}

/** Pinta una portada y la devuelve como imagen WebP. */
export async function paint(name: string, tall: boolean): Promise<Blob> {
  const cover = COVERS[name]!;
  const [w, h] = tall ? [810, 1080] : [1760, 990];
  canvas.style.width = `${w / devicePixelRatio}px`;
  // La cámara mira siempre al suelo: se pinta más alto de la cuenta y se recorta para que lo importante quede donde conviene.
  const high = Math.round(h * 1.5);
  canvas.style.height = `${high / devicePixelRatio}px`;
  const { yaw, pitch, zoom, x, z, side, cut } = tall ? cover.tall : cover.wide;
  Object.assign(renderer, { yaw, pitch, zoom, lookX: x - side * Math.cos(yaw), lookZ: z + side * Math.sin(yaw), quality: 1 });
  const page = new OffscreenCanvas(w, h);
  const brush = page.getContext('2d')!;
  const worlds = cover.slices ?? [cover];
  const [span, slant] = [(w * 1.16) / worlds.length, w * 0.16];
  worlds.forEach((one, i) => {
    world(one, cover.props);
    // Unos cuantos fotogramas para que arranquen las llamas y las motas.
    for (let k = 0; k < 40; k++) renderer.draw(1 / 30, cover.solids, []);
    brush.save();
    if (worlds.length > 1) {
      const left = i * span;
      brush.beginPath();
      for (const [px, py] of [[i ? left : -w, 0], [left + span, 0], [left + span - slant, h], [i ? left - slant : -w, h]] as const) brush.lineTo(px, py);
      brush.clip();
    }
    brush.drawImage(canvas, 0, -cut * high, w, high);
    brush.restore();
    if (i > 0) {
      brush.strokeStyle = '#f6eedc';
      brush.lineWidth = w / 220;
      brush.beginPath();
      brush.moveTo(i * span, 0);
      brush.lineTo(i * span - slant, h);
      brush.stroke();
    }
  });
  return page.convertToBlob({ type: 'image/webp', quality: 0.84 });
}

Object.assign(window, { covers: { names: Object.keys(COVERS), paint } });

// Un enlace por imagen: la pinta y la descarga.
for (const name of Object.keys(COVERS)) for (const tall of [false, true]) {
  const link = document.createElement('a');
  link.href = '#';
  link.textContent = `${name}${tall ? '-tall' : ''}.webp`;
  link.addEventListener('click', async (event) => {
    event.preventDefault();
    const file = document.createElement('a');
    file.href = URL.createObjectURL(await paint(name, tall));
    file.download = link.textContent!;
    file.click();
  });
  document.querySelector('#links')!.append(link);
}
