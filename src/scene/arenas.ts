import { Builder, KIND } from './builder.ts';
import type { Finish } from './builder.ts';
import { clamp, fbm, lerp, mix, noise, rgb, smooth, unit } from './math.ts';
import type { Pose, Vec } from './math.ts';
import * as p from './props.ts';

// Opciones que se pueden combinar con cualquier escenario

export interface TileSet { readonly name: string; readonly pattern: number; readonly a: Vec; readonly b: Vec; readonly c: Vec }
const tiles = (name: string, pattern: number, a: string, b: string, c: string): TileSet => ({ name, pattern, a: rgb(a), b: rgb(b), c: rgb(c) });
/** `a` es la casilla clara, `b` la oscura y `c` las vetas, las grietas o el musgo. */
export const TILES = {
  barro: tiles('Barro y arena', 0, '#e8c898', '#b9593a', '#ffffff'),
  jade: tiles('Jade y mármol', 1, '#ebe4d4', '#1f7a55', '#c9b88a'),
  lava: tiles('Basalto y lava', 2, '#b3a59c', '#62463f', '#ff4a0a'),
  hielo: tiles('Lago helado', 3, '#dff1fa', '#3f86b8', '#ffffff'),
  roble: tiles('Roble', 4, '#dcae74', '#7a4526', '#ffffff'),
  ruina: tiles('Ruina con musgo', 5, '#cdbf9c', '#84775f', '#5d8a35'),
  terracota: tiles('Terracota y crema', 5, '#efdcb8', '#c07a4e', '#a5b06a'),
  lavanda: tiles('Lavanda y cal', 0, '#f0e6da', '#8f78b8', '#ffffff'),
  noche: tiles('Mármol de luna', 1, '#c3cfdb', '#3b5876', '#f3e6b0'),
  palacio: tiles('Granate y oro', 1, '#f0d9b0', '#96324a', '#e5b04a'),
  nubes: tiles('Alabastro y cielo', 1, '#f4ead2', '#4686c8', '#f0c864'),
  coral: tiles('Arena y laguna', 6, '#f0dcb4', '#2f8f98', '#ff9d86'),
  desierto: tiles('Arenisca y lapislázuli', 6, '#edcf96', '#37599c', '#e6b13e'),
  cristal: tiles('Amatista', 7, '#c9b2ee', '#5a3796', '#c04dff'),
  cripta: tiles('Losas de cripta', 5, '#a9adb3', '#565a68', '#4f7d4a'),
} as const;
export type TileName = keyof typeof TILES;

export interface FigureSet {
  readonly name: string;
  readonly w: FigureMaterial;
  readonly b: FigureMaterial;
  readonly metal: Vec;
}
export interface FigureMaterial { readonly color: Vec; readonly grain: Vec; readonly glow: Vec; /** 0 liso, 1 vetas, 2 madera, 3 grietas. */ readonly kind: number; readonly gloss: number }
const material = (color: string, grain = color, kind = 0, gloss = 0.7, glow: Vec = [0, 0, 0]): FigureMaterial => ({ color: rgb(color), grain: rgb(grain), kind, gloss, glow });
const [GOLD, SILVER, BRONZE]: readonly Vec[] = [[0.95, 0.6, 0.18], [0.8, 0.84, 0.9], [0.62, 0.36, 0.18]] as const;
export const FIGURES = {
  porcelana: { name: 'Porcelana y cobalto', w: material('#f3eee2'), b: material('#1b2f6e', '#1b2f6e', 0, 1.1), metal: GOLD! },
  jade: { name: 'Mármol y jade', w: material('#eee9dd', '#8f8a85', 1), b: material('#0f6143', '#4fa47c', 1, 1), metal: GOLD! },
  ambar: { name: 'Ámbar y obsidiana', w: material('#f0a02c', '#a8480c', 1, 1, [0.32, 0.09, 0.01]), b: material('#17131a', '#ff4a10', 3, 1.2), metal: SILVER! },
  hielo: { name: 'Hielo y acero', w: material('#d3ecf8', '#ffffff', 1, 1.3, [0.05, 0.12, 0.17]), b: material('#29386f', '#5a72bb', 1, 1.2), metal: SILVER! },
  hueso: { name: 'Hueso y sangre', w: material('#e7cfa2', '#ad8350', 2, 0.35), b: material('#8a2219', '#4d0f0c', 2, 0.4), metal: BRONZE! },
  piedra: { name: 'Caliza y pizarra', w: material('#d9cda9', '#8a9a55', 1, 0.2), b: material('#4a5560', '#2b3238', 1, 0.3), metal: BRONZE! },
  nacar: { name: 'Nácar y abismo', w: material('#f6dfe0', '#bfe6e6', 1, 1.3), b: material('#0c4d5c', '#2fb7a8', 1, 1.1), metal: GOLD! },
  faraon: { name: 'Alabastro y lapislázuli', w: material('#f1e2c2', '#cfa566', 1, 0.7), b: material('#1c3f97', '#d9a63c', 1, 1), metal: GOLD! },
  cristal: { name: 'Cuarzo y amatista', w: material('#efe6fb', '#ffffff', 1, 1.5, [0.12, 0.09, 0.2]), b: material('#22104f', '#6a35c0', 1, 1.5), metal: SILVER! },
  espectro: { name: 'Espectros', w: material('#d5e6dc', '#ffffff', 1, 0.6, [0.06, 0.14, 0.1]), b: material('#2c2838', '#63ff9a', 3, 0.8), metal: BRONZE! },
} satisfies Record<string, FigureSet>;
export type FigureName = keyof typeof FIGURES;

export interface Light {
  /** De dónde viene el sol o la luna. */
  readonly from: Vec; readonly sun: Vec; readonly sky: Vec; readonly ground: Vec; readonly fog: Vec; readonly exposure: number;
}
const light = (from: Vec, sun: string, power: number, sky: string, fill: number, ground: string, fog: string, exposure = 1): Light => ({
  from: unit(from), sun: rgb(sun).map((c) => c * power) as unknown as Vec, sky: rgb(sky).map((c) => c * fill) as unknown as Vec,
  ground: rgb(ground).map((c) => c * fill * 0.6) as unknown as Vec, fog: rgb(fog), exposure,
});
export const HOURS = {
  dia: { name: 'Día', light: light([-0.55, 1, 0.35], '#fff3d8', 2.6, '#a9c8f0', 0.95, '#b59a72', '#8fb0c8', 0.9) },
  tarde: { name: 'Atardecer', light: light([-0.9, 0.62, -0.1], '#ffb066', 2.9, '#a08cc8', 0.85, '#a8674e', '#7a4a52', 0.95) },
  noche: { name: 'Noche', light: light([0.5, 0.95, -0.2], '#9dbcff', 0.95, '#40589a', 0.75, '#2a3350', '#0b1226', 1.15) },
} as const;
export type HourName = keyof typeof HOURS | 'propia';

export interface Motes {
  readonly color: Vec; readonly count: number; readonly size: number;
  /** Velocidad vertical y cuánto se balancea. */
  readonly rise: number; readonly drift: number;
  /** Brilla en lugar de tapar, y parpadea. */
  readonly bright?: boolean; readonly blink?: boolean;
}
export interface Liquid { readonly kind: 0 | 1 | 2 | 3; readonly y: number; readonly shallow: Vec; readonly deep: Vec; readonly foam: Vec }
export interface Mover { readonly mesh: Float32Array; readonly motion: (time: number) => Pose }

export interface Arena {
  readonly name: string;
  readonly note: string;
  readonly opening?: { readonly name: string; readonly line: string; readonly rest: string };
  readonly light: Light;
  readonly fog?: readonly [number, number];
  readonly caustic?: number;
  readonly liquid?: Liquid;
  readonly height: (x: number, z: number) => number;
  readonly ground: (x: number, z: number, h: number, steep: number) => Vec;
  readonly groundFinish?: Finish;
  readonly motes: readonly Motes[];
  readonly tiles: TileName;
  readonly figures: FigureName;
  readonly build: (kit: Kit) => void;
}

/** Herramientas para poblar un escenario apoyando cada cosa en el terreno. */
export class Kit {
  readonly b: Builder;
  readonly movers: Mover[] = [];
  readonly #height: (x: number, z: number) => number;
  readonly #taken: [number, number, number][] = [];
  readonly #liquid: number;

  constructor(seed: number, height: (x: number, z: number) => number, liquid = -99) {
    this.b = new Builder(seed);
    this.#height = height;
    this.#liquid = liquid;
  }

  put(x: number, z: number, build: () => void, more: Pose = {}, room = 1): void {
    this.#taken.push([x, z, room]);
    this.b.at({ x, z, ...more, y: this.#height(x, z) + (more.y ?? 0) }, build);
  }

  /** Reparte cosas por el terreno. Las altas nunca van pegadas al tablero, para no taparlo. */
  scatter(count: number, { room = 0.8, tall = false, wet = false, where = (): boolean => true }: {
    room?: number; tall?: boolean; wet?: boolean; where?: (x: number, z: number) => boolean;
  }, build: (x: number, z: number) => void): void {
    const { b } = this;
    for (let placed = 0, tries = 0; placed < count * 1.35 && tries < count * 40; tries++) {
      const [x, z] = [b.between(-15, 15), b.between(-15, 17)];
      if (Math.max(Math.abs(x), Math.abs(z)) < 6.35 + (tall ? 0.6 : 0)) continue;
      if (tall && z > -6 && z < 10.5 && (z > 5 || Math.abs(x) < 7.2)) continue;
      if (!where(x, z) || (this.#height(x, z) < this.#liquid + 0.08) !== wet) continue;
      if (this.#taken.some(([tx, tz, r]) => Math.hypot(tx - x, tz - z) < (r + room) * 0.8)) continue;
      this.put(x, z, () => build(x, z), { ry: b.between(0, 6.28) }, room);
      placed++;
    }
  }

  move(build: (b: Builder) => void, motion: (time: number) => Pose): void {
    const b = new Builder(this.movers.length + 3);
    build(b);
    this.movers.push({ mesh: b.mesh(), motion });
  }
}

const edge = (x: number, z: number): number => Math.max(Math.abs(x), Math.abs(z));
/** Explanada bajo el tablero que se funde con el terreno. */
const around = (wild: (x: number, z: number) => number, from = 5.9, to = 7.8) => (x: number, z: number): number => {
  const far = smooth(from, to, edge(x, z) + 0.5 * (noise(x * 0.8, z * 0.8) - 0.5));
  return far === 0 ? -0.45 : lerp(-0.45, wild(x, z), far);
};

/** Estrado que rodea el tablero, con escalón y cuatro pedestales. */
function podium({ b }: Kit, stone: Vec, trim: Vec, finish: Finish, corner: (x: number, z: number) => void, gloss = 0.2): void {
  const ring = (inner: number, outer: number, y: number, h: number, color: Vec, f: Finish): void => {
    const [mid, wide] = [(inner + outer) / 2, outer - inner];
    for (const s of [-1, 1]) {
      b.at({ z: s * mid, y }, () => b.box(outer * 2, h, wide, color, f, 0.05));
      b.at({ x: s * mid, y }, () => b.box(wide, h, inner * 2, color, f, 0.05));
    }
  };
  ring(5.0, 5.85, -0.7, 0.42, mix(stone, [0, 0, 0], 0.18), finish);
  ring(4.16, 5.12, -0.7, 0.74, stone, finish);
  ring(4.0, 4.17, -0.7, 0.77, trim, { gloss: 0.9 + gloss });
  for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) {
    b.at({ x: s * 5.0, z: i * 1.18, y: -0.4 }, () => b.box(0.42, 0.62, 0.5, mix(stone, trim, 0.25), { gloss }, 0.07, 0.86));
    b.at({ z: s * 5.0, x: i * 1.18, y: -0.4 }, () => b.box(0.5, s > 0 ? 0.5 : 0.62, 0.42, mix(stone, trim, 0.25), { gloss }, 0.07, 0.86));
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    b.at({ x: x * 4.98, z: z * 4.98, y: -0.7 }, () => {
      b.box(1.5, 0.98, 1.5, stone, finish, 0.09, 0.94);
      b.at({ y: 0.98 }, () => {
        b.box(1.14, 0.12, 1.14, trim, { gloss: 0.8 });
        b.at({ y: 0.12 }, () => corner(x, z));
      });
    });
  }
}

/** Camino de losas que sale del estrado hacia el fondo. */
function path(kit: Kit, color: Vec, wind = 0.8): void {
  for (let i = 0; i < 13; i++) {
    const z = -6.4 - i * 0.72;
    const x = Math.sin(i * 0.5) * wind;
    kit.put(x, z, () => kit.b.prism(kit.b.polygon(7, kit.b.between(0.42, 0.6), i), 0.12, p.vary(kit.b, color), {}, 0.05), { y: -0.05 }, 0.7);
  }
}

const C = (hex: string): Vec => rgb(hex);
const layers = (low: Vec, high: Vec, cliff: Vec, scale = 0.6) => (x: number, z: number, _h: number, steep: number): Vec =>
  mix(mix(low, high, smooth(0.3, 0.7, fbm(x * scale, z * scale))), cliff, smooth(0.5, 0.9, steep));

export const ARENAS = {
  patio: {
    name: 'Patio andaluz', note: 'Arcos de herradura, naranjos, geranios y una fuente',
    opening: { name: 'Apertura española', line: 'e4 e5 Nf3 Nc6 Bb5', rest: 'a6 Bxc6 dxc6 O-O f6' },
    light: light([-0.6, 1, 0.45], '#ffefcf', 2.7, '#a8c8f2', 0.95, '#c89a6a', '#c9a883', 0.88), fog: [13, 21],
    height: () => -0.45, ground: (x, z) => mix(C('#c98a5e'), C('#b06a45'), fbm(x, z)), groundFinish: { kind: KIND.paving, gloss: 0.15 },
    motes: [{ color: [1, 0.9, 0.6], count: 40, size: 0.05, rise: 0.05, drift: 0.4, bright: true }, { color: [0.9, 0.12, 0.25], count: 16, size: 0.13, rise: -0.35, drift: 0.8 }],
    tiles: 'barro', figures: 'porcelana',
    build: (kit) => {
      const { b } = kit;
      const [lime, clay, orange] = [C('#f4ede0'), C('#b7552f'), C('#f08a1c')];
      podium(kit, C('#efe6d6'), C('#2a56a8'), { kind: KIND.azulejo, gloss: 0.8 }, () => p.pot(b, 0.85, clay, () => p.bush(b, 0.62, C('#3f7a34'), C('#e2324a'))));
      const cloister = (count: number): void => {
        p.arcade(b, count, 2.1, 3.3, lime, {}, 1, 0.5);
        b.at({ z: 0.27 }, () => { for (let i = 0; i <= count; i++) b.at({ x: (i - count / 2) * 2.1 }, () => b.box(0.62, 0.95, 0.12, lime, { kind: KIND.azulejo, gloss: 0.8 })); });
        b.at({ y: 3.3 }, () => { b.box(count * 2.1 + 0.2, 0.16, 0.75, C('#d9b98a')); b.at({ y: 0.14, z: -0.5, rx: 0.34 }, () => b.box(count * 2.1 + 0.4, 0.14, 2.2, clay, { kind: KIND.roof })); });
        for (let i = 0; i < count; i++) b.at({ x: (i - count / 2 + 0.5) * 2.1, y: 2.55, z: 0.3 }, () => {
          b.at({ x: 1.05 }, () => p.pot(b, 0.36, C('#2a56a8'), () => p.bush(b, 0.32, C('#4d8a3a'), i % 2 ? C('#ef4668') : C('#f7f2ea'))));
        });
      };
      kit.put(0, -10.6, () => cloister(9), {}, 0);
      kit.put(-10.2, -2.4, () => cloister(7), { ry: Math.PI / 2 }, 0);
      kit.put(10.2, -2.4, () => cloister(7), { ry: -Math.PI / 2 }, 0);
      for (const s of [-1, 1]) b.at({ x: s * 5.5, z: -11.8, y: -0.45 }, () => b.box(3.4, 6, 0.6, lime));
      kit.put(0, -8.1, () => p.fountain(b, 1.45, C('#efe6d6'), C('#7fd3dc')), {}, 1.6);
      for (const [x, z] of [[-4.6, -8.3], [4.6, -8.3], [-8, -5], [8, -5], [-8, 0.4], [8, 0.4]] as const) kit.put(x, z, () => {
        b.prism(b.polygon(8, 0.8, 0.39), 0.3, lime, { kind: KIND.azulejo, gloss: 0.8 });
        b.at({ y: 0.25 }, () => p.tree(b, 2.5, C('#3a7030'), orange));
      }, {}, 1);
      for (const [x, z] of [[-7.9, -2.4], [7.9, -2.4], [-7.7, 3.4], [7.7, 3.4], [-2.4, -8.8], [2.4, -8.8], [-7, 6.6], [7, 6.6]] as const) {
        kit.put(x, z, () => p.pot(b, 0.9, p.vary(b, clay), () => p.bush(b, 0.6, C('#4b8538'), b.random() < 0.5 ? C('#ea2f55') : C('#f25fa0'))));
        kit.put(x + 0.75, z + 0.35, () => p.pot(b, 0.55, C('#2a56a8'), () => p.bush(b, 0.4, C('#4b8538'), C('#ffd23c'))));
      }
      for (const s of [-1, 1]) kit.put(s * 6.9, -7, () => p.lantern(b, 2.2, C('#2b2b30')));
    },
  },
  toscana: {
    name: 'Villa en la Toscana', note: 'Viñas, cipreses y una villa al atardecer',
    opening: { name: 'Apertura italiana', line: 'e4 e5 Nf3 Nc6 Bc4', rest: 'Bc5 c3 Nf6 d4 exd4 cxd4' },
    light: light([-0.9, 0.68, 0.1], '#ffbf73', 3, '#9fa6d8', 0.85, '#a8764a', '#c98a5a', 0.92), fog: [12, 20],
    height: around((x, z) => 0.7 * Math.sin(x * 0.32 + 1) * Math.cos(z * 0.28) + 0.09 * -Math.min(0, z + 6) * 1.6 - Math.max(0, z - 6) * 0.35),
    ground: layers(C('#7f8f3a'), C('#c4a94e'), C('#a87846')),
    motes: [{ color: [1, 0.75, 0.35], count: 70, size: 0.05, rise: 0.06, drift: 0.6, bright: true }],
    tiles: 'terracota', figures: 'jade',
    build: (kit) => {
      const { b } = kit;
      const stone = C('#d9bf94');
      podium(kit, stone, C('#a4502f'), { kind: KIND.ashlar }, (x, z) => (z < 0 ? p.cypress(b, 2.6) : p.pot(b, 0.8, C('#b35c36'), () => p.bush(b, 0.6, C('#6f8f3e'), C('#ffe27a')))));
      path(kit, C('#d8c19a'), 1);
      kit.put(3.6, -10.8, () => {
        p.house(b, 3.6, 2.8, 2, C('#e9b877'), C('#b4532e'), { steep: 0.3 });
        b.at({ x: -2.6, z: 0.2 }, () => p.house(b, 2, 2, 1.4, C('#e3c08c'), C('#a94b2a'), { steep: 0.3 }));
        b.at({ x: 2.5, z: -0.2 }, () => p.tower(b, 0.72, 3.1, C('#dfb27a'), C('#b4532e')));
      }, { ry: -0.25 }, 3);
      for (let row = 0; row < 7; row++) for (let i = 0; i < 9; i++) {
        const [x, z] = [-7.4 - row * 0.95, -8.5 + i * 1.05];
        kit.put(x, z, () => {
          b.box(0.06, 0.75, 0.06, p.WOOD);
          b.at({ y: 0.5 }, () => b.at({ sz: 1.7 }, () => b.ball(0.3, p.vary(b, C('#5d7f2c')), { kind: KIND.leaves, rough: 0.4, sway: 0.3, detail: 7 })));
          for (let k = 0; k < 3; k++) b.at({ x: 0.26, y: 0.4, z: k * 0.25 - 0.25 }, () => b.ball(0.085, C('#4b1c4f'), { detail: 5, gloss: 0.5 }));
        }, {}, 0.4);
      }
      for (let i = 0; i < 8; i++) kit.put(7.3 + Math.sin(i) * 0.3, 2.8 - i * 1.5, () => p.cypress(b, b.between(2.4, 3.2)), {}, 0.6);
      for (let i = 0; i < 5; i++) kit.put(-5.4 + i * 1.5, -11.8 - (i % 2) * 0.6, () => p.cypress(b, b.between(2.6, 3.6)), {}, 0.6);
      kit.put(-3.7, -8.3, () => {
        b.cone(0.62, 0.6, stone, { kind: KIND.ashlar }, 12, 0.6);
        for (const s of [-1, 1]) b.at({ x: s * 0.52 }, () => b.box(0.1, 1.5, 0.1, p.WOOD));
        b.at({ y: 1.45 }, () => p.gable(b, 1.3, 1, 0.4, C('#b4532e')));
      });
      for (const [x, z] of [[9.6, 1.8], [10.8, -1.6], [9.6, -5]] as const) kit.put(x, z, () => p.tree(b, 1.9, C('#8a9a5c'), C('#4d5a30')));
      kit.put(6.9, 6.4, () => { for (const [x, z] of [[0, 0], [0.75, 0.2], [0.35, -0.6]] as const) b.at({ x, z }, () => p.barrel(b, 0.8)); });
      kit.scatter(50, { room: 0.35 }, () => p.flowers(b, 0.45, [C('#e8402c'), C('#ffd44a')], C('#8a9a3c')));
      kit.scatter(10, { room: 0.6 }, () => p.rock(b, 0.3, C('#bda37c')));
    },
  },
  etna: {
    name: 'Forja del Etna', note: 'Un lago de lava, columnas de basalto y el volcán en erupción',
    opening: { name: 'Defensa siciliana', line: 'e4 c5', rest: 'Nf3 d6 d4 cxd4 Nxd4 Nf6' },
    light: light([0.5, 0.9, 0.35], '#ff9a66', 1.25, '#6d4a78', 0.8, '#ff5a1c', '#2a0d12', 1.12), fog: [11, 19],
    liquid: { kind: 1, y: -1.05, shallow: [1.5, 0.2, 0.015], deep: [0.07, 0.015, 0.02], foam: [1, 0.3, 0.03] },
    height: around((x, z) => {
      const volcano = 5.6 * Math.exp(-((Math.hypot(x - 1, (z + 13) * 0.95) / 3.3) ** 1.25)) - 0.4 * smooth(1.1, 0.3, Math.hypot(x - 1, z + 13)) * 3;
      return -1.75 + 1.9 * smooth(0.5, 0.75, fbm(x * 0.33 + 5, z * 0.33)) + volcano;
    }, 5.95, 7.1),
    ground: (x, z, h, steep) => {
      const down = Math.hypot(x - 1, z + 13);
      const river = Math.abs(Math.sin(Math.atan2(z + 13, x - 1) * 3.5 + noise(x, z) * 1.6));
      const hot = down < 5 && h > 0 ? smooth(0.17, 0.02, river) : 0;
      return mix(mix(mix(C('#3d3236'), C('#5b4a4a'), fbm(x, z)), C('#241c22'), smooth(0.3, 0.8, steep)), [5, 1, 0.08], hot);
    },
    motes: [{ color: [1.6, 0.5, 0.08], count: 170, size: 0.07, rise: 0.9, drift: 0.7, bright: true, blink: true }],
    tiles: 'lava', figures: 'ambar',
    build: (kit) => {
      const { b } = kit;
      const [basalt, hot] = [C('#4c4147'), [1.1, 0.2, 0.02] as Vec];
      podium(kit, C('#57494c'), hot, { kind: KIND.ashlar }, () => p.brazier(b, 0.95, C('#2f272c')));
      const pillars = (count: number, tall: number): void => {
        for (let i = 0; i < count; i++) {
          const [q, r] = [Math.round(b.between(-2, 2)), Math.round(b.between(-2, 2))];
          b.at({ x: (q + (r % 2) * 0.5) * 0.62, z: r * 0.54 }, () => b.prism(b.polygon(6, 0.35, 0.52), tall * b.between(0.3, 1), p.vary(b, basalt), {}, 0.05));
        }
      };
      for (const [x, z, h] of [[-8.6, -6.6, 3], [-10.4, -3, 2.3], [8.8, -3.4, 2.5], [10.6, 0.4, 1.8], [-8.6, 2.2, 1.3], [7.8, 5, 0.9], [-5.8, -10.6, 3.2], [-7.4, 6.8, 0.8]] as const) {
        kit.put(x, z, () => pillars(17, h), { y: -0.6 }, 1.6);
      }
      kit.scatter(16, { tall: true, room: 0.7 }, () => p.crystal(b, b.between(0.8, 1.5), C('#2b2230'), 4));
      kit.scatter(30, { room: 0.5 }, () => p.rock(b, b.between(0.2, 0.45), C('#4a3d42'), C('#6b5450')));
      kit.scatter(18, { room: 0.5, wet: true }, () => b.at({ y: 0.55 }, () => p.rock(b, b.between(0.3, 0.55), C('#2f262b'))));
      for (let i = 0; i < 5; i++) b.at({ x: 1 + b.between(-0.3, 0.3), z: -13 + b.between(-0.3, 0.3), y: 3.2 }, () => b.flame(3.2, [1, 0.32, 0.06], true));
      // Restos de un arco y cadenas de una forja antigua.
      kit.put(-4.2, -8.2, () => { p.arcade(b, 1, 2.6, 3.1, C('#4c4147'), { kind: KIND.ashlar }, 0, 0.7); }, { ry: 0.35 }, 1.3);
      kit.put(6, -8, () => { b.box(1.1, 0.5, 0.8, basalt); b.at({ y: 0.5 }, () => { b.box(0.5, 0.35, 0.4, C('#6c6a72'), { gloss: 0.8 }); b.at({ y: 0.35 }, () => b.box(1.25, 0.3, 0.5, C('#8a8892'), { gloss: 1 })); }); }, { ry: -0.4 });
    },
  },
  provenza: {
    name: 'Campos de Provenza', note: 'Lavanda al viento, un molino y una casa de piedra',
    opening: { name: 'Defensa francesa', line: 'e4 e6', rest: 'd4 d5 exd5 exd5 Nf3 Nf6' },
    light: light([-0.75, 0.8, 0.35], '#ffd9ae', 2.6, '#b3a8ea', 0.95, '#a08a72', '#b48fb0', 0.92), fog: [12, 20],
    height: around((x, z) => 0.35 * Math.sin(x * 0.3) + 0.3 * Math.cos(z * 0.35 + 1) - Math.max(0, z - 6) * 0.3 - Math.min(0, z + 7) * 0.13),
    ground: (x, z) => mix(mix(C('#a8925c'), C('#7f9148'), fbm(x * 0.8, z * 0.8)), C('#8d7560'), smooth(6.4, 7.4, Math.abs(x)) * 0.8),
    motes: [{ color: [0.75, 0.5, 1], count: 60, size: 0.09, rise: -0.12, drift: 1.1 }, { color: [1, 0.85, 0.5], count: 30, size: 0.05, rise: 0.05, drift: 0.7, bright: true }],
    tiles: 'lavanda', figures: 'porcelana',
    build: (kit) => {
      const { b } = kit;
      const stone = C('#dccdb0');
      podium(kit, stone, C('#8066b5'), { kind: KIND.ashlar }, () => p.pot(b, 0.8, C('#efe7da'), () => p.lavender(b, 0.95)));
      path(kit, C('#d9c9a8'), 0.5);
      for (const s of [-1, 1]) for (let row = 0; row < 7; row++) for (let i = 0; i < 22; i++) {
        const [x, z] = [s * (7 + row * 1.12), -9.5 + i * 0.72];
        if (s > 0 && z < -5.4 && row < 6) continue;
        kit.put(x, z, () => p.lavender(b, b.between(0.62, 0.8)), {}, 0.3);
      }
      kit.put(8.6, -8.8, () => {
        b.cone(1.2, 3.2, C('#efe6d4'), { kind: KIND.ashlar }, 16, 0.86);
        b.at({ y: 3.2 }, () => b.cone(1.08, 1, C('#5a5e78'), { kind: KIND.roof }, 16));
        b.at({ z: 1.12 }, () => b.box(0.5, 1, 0.16, p.DARK_WOOD, { kind: KIND.planks }));
      }, { ry: -0.5 }, 2);
      const axle: Pose = { x: 8.05, y: 2.75, z: -7.6, ry: -0.5 };
      kit.move((m) => {
        for (let i = 0; i < 4; i++) m.at({ rz: i * Math.PI / 2 }, () => {
          m.at({ y: 0.1 }, () => m.box(0.08, 2.1, 0.08, p.WOOD));
          m.at({ x: 0.24, y: 0.5 }, () => m.box(0.42, 1.55, 0.03, C('#f4ead6'), {}, 0.01));
        });
        m.ball(0.16, p.DARK_WOOD, { detail: 6 });
      }, (t) => ({ ...axle, rz: t * 0.55 }));
      kit.put(-3.7, -10.3, () => { p.house(b, 3.4, 2.4, 1.6, C('#dcc8a4'), C('#b8694a'), { kind: KIND.ashlar, steep: 0.32 }); b.at({ x: 2.3 }, () => p.house(b, 1.7, 1.8, 1.1, C('#d2bd98'), C('#a85e42'), { kind: KIND.ashlar, steep: 0.32 })); }, { ry: 0.2 }, 2.6);
      kit.put(3.4, -9.6, () => p.tree(b, 3.2, C('#8b9b62')), {}, 1.2);
      kit.put(-7.6, -10.8, () => p.cypress(b, 3.2)); kit.put(-6.4, -12, () => p.cypress(b, 3.6)); kit.put(0.9, -12, () => p.cypress(b, 3.3));
      for (const [x, z] of [[-6.6, 6.8], [6.4, 7]] as const) kit.put(x, z, () => { p.barrel(b, 0.7); b.at({ x: 0.8 }, () => p.pot(b, 0.6, C('#c46f4a'), () => p.flowers(b, 0.7, [C('#ffd84a')]))); });
      kit.scatter(70, { room: 0.3 }, () => p.flowers(b, 0.4, [C('#e8342c'), C('#f4e9dc'), C('#f0c43a')], C('#8d9c4e')));
    },
  },
  alpes: {
    name: 'Refugio en los Alpes', note: 'Nieve, abetos, un lago helado y un refugio encendido',
    opening: { name: 'Defensa Caro-Kann', line: 'e4 c6', rest: 'd4 d5 Nc3 dxe4 Nxe4 Bf5' },
    light: light([-0.7, 0.8, 0.2], '#ffd0a8', 1.9, '#8fb2ef', 1.05, '#8794c0', '#93a9d6', 0.88), fog: [12, 20],
    liquid: { kind: 0, y: -0.75, shallow: C('#9fd4ea'), deep: C('#2f6f9f'), foam: C('#ffffff') },
    height: around((x, z) => {
      const rough = 0.75 + 0.5 * fbm(x * 1.3, z * 1.3);
      const peak = (px: number, pz: number, h: number, r: number): number => h * Math.max(0, 1 - Math.hypot(x - px, z - pz) / r) ** 1.15 * rough;
      return 0.15 + 0.5 * fbm(x * 0.35, z * 0.35) - 1.7 * smooth(3, 1.6, Math.hypot(x - 9, (z - 1) * 0.75)) + peak(-6, -14, 6, 5.5) + peak(1, -16.5, 7, 6) + peak(8, -14.5, 5.4, 5) + peak(-14, -7, 4.4, 4.5);
    }),
    ground: (x, z, _h, steep) => mix(mix(C('#e9f0fb'), C('#cbd9f0'), fbm(x, z)), C('#5d6b86'), smooth(0.5, 0.72, steep + 0.12 * noise(x * 3, z * 3))),
    groundFinish: { kind: KIND.snow, gloss: 0.2 },
    motes: [{ color: [1, 1, 1], count: 380, size: 0.085, rise: -0.75, drift: 0.8 }],
    tiles: 'hielo', figures: 'hueso',
    build: (kit) => {
      const { b } = kit;
      const [snow, green, stone] = [C('#eef4ff'), C('#2f5e4c'), C('#8792a8')];
      podium(kit, stone, C('#6b4226'), { kind: KIND.ashlar }, () => p.brazier(b, 0.9, C('#5a5f70')));
      for (let i = -4; i <= 4; i++) for (const s of [-1, 1]) b.at({ x: s * 5.45, z: i * 1.1, y: -0.3 }, () => b.ball(0.42, snow, { squash: 0.35, rough: 0.3, detail: 7, kind: KIND.snow }));
      kit.put(-8.9, -7.6, () => {
        b.box(3.4, 0.5, 2.8, stone, { kind: KIND.ashlar });
        b.at({ y: 0.45 }, () => p.house(b, 3.1, 2.5, 1.5, C('#8d5a34'), C('#8d5a34'), { kind: KIND.planks, steep: 0.42 }));
        b.at({ y: 2.03 }, () => p.gable(b, 3.3, 2.7, 1.36, snow, { kind: KIND.snow }));
        b.at({ z: 2 }, () => p.fence(b, 3.4));
        b.at({ x: 1.5, z: 1.9, y: 0.5 }, () => b.flame(0, [1, 0.55, 0.2]));
      }, { ry: 0.6 }, 2.6);
      kit.put(6.7, 6.3, () => {
        for (const [y, r] of [[0.32, 0.42], [0.88, 0.31], [1.3, 0.22]] as const) b.at({ y }, () => b.ball(r, snow, { kind: KIND.snow }));
        b.at({ y: 1.32, z: 0.2, rx: 1.5 }, () => b.cone(0.05, 0.28, C('#f07a1c'), {}, 6));
        for (const x of [-0.08, 0.08]) b.at({ x, y: 1.38, z: 0.19 }, () => b.ball(0.03, [0.01, 0.01, 0.01], { detail: 5 }));
        b.at({ y: 1.09 }, () => b.lathe([[0.16, 0], [0.27, 0.02], [0.27, 0.1], [0.16, 0.12]], C('#c4302b')));
        b.at({ y: 1.46 }, () => { b.cone(0.27, 0.05, [0.03, 0.03, 0.04], {}, 12, 0.27); b.cone(0.17, 0.3, [0.03, 0.03, 0.04], {}, 12, 0.17); });
      }, { ry: -0.4 });
      kit.scatter(46, { tall: true, room: 0.75 }, () => p.pine(b, b.between(1.7, 3.3), green, b.between(0.45, 0.85)));
      kit.scatter(24, { room: 0.6 }, () => p.rock(b, b.between(0.22, 0.5), C('#6f7a90'), snow));
      kit.scatter(8, { room: 0.8, where: (_x, z) => z > 3 }, () => p.pine(b, 0.8, green, 0.7));
      kit.put(9, 1.2, () => { b.at({ y: 1.05 }, () => { for (let i = 0; i < 6; i++) b.at({ x: b.between(-1, 1), z: b.between(-1.4, 1.4) }, () => b.prism(b.polygon(6, b.between(0.3, 0.6), i), 0.09, C('#dff3fc'), { gloss: 1 }, 0.03)); }); }, {}, 0.1);
    },
  },
  jardin: {
    name: 'Jardín de la dama', note: 'Un jardín de noche con setos en forma de figuras, rosales y luciérnagas',
    opening: { name: 'Gambito de dama', line: 'd4 d5 c4', rest: 'e6 Nc3 Nf6 cxd5 exd5' },
    light: light([0.55, 0.95, -0.15], '#a9c6ff', 1.2, '#4d6aa8', 0.95, '#2f4a48', '#0c1a2c', 1.18), fog: [12, 20],
    liquid: { kind: 0, y: -0.62, shallow: C('#3f8a9c'), deep: C('#123a5c'), foam: C('#bfe3ea') },
    height: around((x, z) => 0.05 + 0.15 * fbm(x, z) - 1.5 * smooth(2.1, 1.6, Math.hypot(x, z + 9.3))),
    ground: (x, z) => {
      const mown = Math.floor((x + 60) / 1.1) % 2 ? 0.12 : 0;
      return mix(mix(C('#3f7a45'), C('#4f8f4a'), fbm(x, z)), [0.01, 0.05, 0.03], mown);
    },
    motes: [{ color: [1.1, 1.2, 0.25], count: 90, size: 0.09, rise: 0.04, drift: 1.1, bright: true, blink: true }, { color: [0.95, 0.55, 0.7], count: 26, size: 0.1, rise: -0.2, drift: 1 }],
    tiles: 'noche', figures: 'jade',
    build: (kit) => {
      const { b } = kit;
      const [marble, leaf, rose] = [C('#cdd5df'), C('#2e6b3c'), C('#e02a55')];
      const ball = (y: number, r: number, squash = 1): void => b.at({ y }, () => b.ball(r, p.vary(b, leaf, 0.08), { kind: KIND.leaves, rough: 0.1, grain: 5, detail: 12, squash }));
      const body = (h: number): void => {
        b.lathe([[0, 0], [0.5, 0], [0.54, 0.12], [0.44, 0.3], [0.2, h * 0.55], [0.17, h * 0.78], [0, h * 0.8]], leaf, { kind: KIND.leaves }, 16);
        ball(h * 0.79, 0.34, 0.32);
      };
      const topiary = [
        () => { body(1.6); ball(1.62, 0.33); },
        () => { body(1.9); b.at({ y: 1.5 }, () => { b.lathe([[0, 0], [0.3, 0], [0.36, 0.5], [0, 0.5]], leaf, { kind: KIND.leaves }, 16); for (let i = 0; i < 5; i++) b.at({ ry: i * 1.257, y: 0.45 }, () => b.at({ x: 0.27 }, () => b.box(0.2, 0.24, 0.2, leaf, { kind: KIND.leaves }))); }); },
        () => { body(2.1); ball(2.02, 0.32, 1.35); ball(2.52, 0.1); },
        () => { body(2.4); b.at({ y: 1.95 }, () => { b.lathe([[0, 0], [0.17, 0], [0.38, 0.55], [0, 0.45]], leaf, { kind: KIND.leaves }, 16); for (let i = 0; i < 8; i++) b.at({ ry: i * 0.785, y: 0.56 }, () => b.at({ x: 0.34 }, () => b.ball(0.09, leaf, { kind: KIND.leaves, detail: 6 }))); }); ball(2.58, 0.13); },
      ];
      podium(kit, marble, C('#c9a24a'), { kind: KIND.ashlar, gloss: 0.4 }, () => p.lantern(b, 1.5, C('#3a3f4c'), [1, 0.72, 0.35]));
      const hedge = (x: number, z: number, w: number, d: number): void => kit.put(x, z, () => {
        b.box(w, 0.75, d, leaf, { kind: KIND.leaves }, 0.1);
        for (let i = 0; i < Math.max(w, d) * 3; i++) b.at({ x: b.between(-w, w) / 2, z: b.between(-d, d) / 2, y: b.between(0.35, 0.8) }, () => b.ball(0.1, p.vary(b, rose), { detail: 5, glow: 0.08 }));
      }, {}, 0);
      for (const s of [-1, 1]) {
        hedge(s * 7, -1.4, 0.55, 8.4); hedge(s * 9.7, -2, 0.55, 9.6); hedge(s * 5, -7.2, 4.4, 0.55); hedge(s * 6.6, -11.6, 6.6, 0.55);
        for (let i = 0; i < 4; i++) kit.put(s * 8.35, 2 - i * 2.35, () => { b.box(1.1, 0.28, 1.1, marble, { gloss: 0.3 }); b.at({ y: 0.28 }, topiary[(i + (s > 0 ? 0 : 0)) % 4]!); }, {}, 0.7);
        kit.put(s * 3.7, -9.6, () => { b.box(1.1, 0.28, 1.1, marble); b.at({ y: 0.28 }, topiary[3]!); });
        kit.put(s * 6.2, -9.4, () => p.tree(b, 2.6, C('#d98aa8')), {}, 1);
        kit.put(s * 11.6, -4, () => p.tree(b, 3, C('#c9789c')), {}, 1);
        kit.put(s * 6.9, 5.4, () => p.bush(b, 0.65, leaf, C('#f4eef2')));
        kit.put(s * 2.4, -7.4, () => p.lantern(b, 1.8, C('#3a3f4c'), [1, 0.72, 0.35]));
      }
      kit.put(0, -9.3, () => { b.at({ y: 1.3 }, () => p.fountain(b, 0.95, marble, C('#8fd6e6'), { gloss: 0.4 })); for (let i = 0; i < 18; i++) b.at({ ry: i * 0.349, y: 1.35 }, () => b.at({ x: 2.1 }, () => b.box(0.35, 0.24, 0.66, marble, { gloss: 0.3 }))); }, {}, 2);
      for (let i = 0; i < 8; i++) kit.put(Math.cos(i * 2.4) * 1.45, -9.3 + Math.sin(i * 2.4) * 1.45, () => b.at({ y: 0.86 }, () => { b.lathe([[0, 0], [0.2, 0], [0, 0.03]], C('#3f8a4a'), {}, 9); b.ball(0.08, C('#f7c4dc'), { detail: 5, glow: 0.25 }); }), {}, 0);
      kit.put(0, -13, () => p.arcade(b, 5, 1.9, 3, marble, {}, 0, 0.4), {}, 0);
      kit.scatter(60, { room: 0.35 }, () => p.flowers(b, 0.42, [C('#f4f0ff'), C('#e85a86'), C('#8f7bf0')], C('#3f7a45')));
    },
  },
  fiordo: {
    name: 'Fiordo vikingo', note: 'Un drakkar, casas largas y la aurora reflejada en el agua',
    opening: { name: 'Defensa escandinava', line: 'e4 d5', rest: 'exd5 Qxd5 Nc3 Qa5' },
    light: light([0.35, 0.95, -0.3], '#8ff0cf', 1.15, '#3f6a9c', 0.95, '#25403f', '#081624', 1.16), fog: [12, 20],
    liquid: { kind: 3, y: -0.85, shallow: C('#2f8f90'), deep: C('#0b2c4c'), foam: C('#d3f2ee') },
    height: around((x, z) => {
      const land = Math.max(smooth(6.8, 9.6, -x + 0.12 * z), smooth(9.5, 12.5, x - 0.2 * z), smooth(-11, -14, z) * 0.9);
      return -2.3 + land * (2.7 + 2.2 * fbm(x * 0.4, z * 0.4)) + smooth(11, 15, Math.abs(x)) * 2.2;
    }, 5.95, 7.2),
    ground: (x, z, h, steep) => mix(mix(mix(C('#5a7050'), C('#7d8a5c'), fbm(x, z)), C('#e4eef2'), smooth(1.1, 2, h + noise(x, z))), C('#4b5563'), smooth(0.4, 0.7, steep)),
    motes: [{ color: [0.85, 0.95, 1], count: 110, size: 0.06, rise: -0.3, drift: 0.7 }, { color: [0.3, 1.1, 0.6], count: 34, size: 0.09, rise: 0.12, drift: 0.9, bright: true, blink: true }],
    tiles: 'roble', figures: 'hueso',
    build: (kit) => {
      const { b } = kit;
      const [stone, green] = [C('#69727e'), C('#2c5648')];
      podium(kit, C('#6b4a30'), C('#a8803c'), { kind: KIND.planks }, (_x, z) => (z < 0
        ? p.brazier(b, 1.05, C('#3a3436'))
        : b.at({}, () => { p.brazier(b, 0.85, C('#3a3436')); })));
      kit.move((m) => p.boat(m, 4.6, C('#b3362a')), (t) => ({ x: 1.6, z: -9.3, y: -0.98 + 0.05 * Math.sin(t * 0.9), ry: 0.25, rx: 0.035 * Math.sin(t * 0.7), rz: 0.02 * Math.sin(t * 0.8 + 1) }));
      kit.move((m) => p.boat(m, 1.9, C('#d6b265')), (t) => ({ x: 8.2, z: 2.8, y: -0.92 + 0.04 * Math.sin(t + 2), ry: 1.9, rx: 0.05 * Math.sin(t * 0.9) }));
      const longhouse = (): void => {
        b.box(4.4, 0.75, 2.2, C('#7a5233'), { kind: KIND.planks });
        b.at({ y: 0.6, ry: Math.PI / 2 }, () => p.gable(b, 2.4, 4.6, 1.7, C('#5f6b46'), { kind: KIND.leaves }));
        for (const s of [-1, 1]) b.at({ x: s * 2.2, y: 0.6, ry: Math.PI / 2 }, () => {
          b.extrude([[-1.1, 0], [0, 1.6], [1.1, 0]], 0.1, C('#7a5233'), { kind: KIND.planks });
          for (const k of [-1, 1]) b.at({ rz: k * 0.62, y: 1.45, x: k * 0.1 }, () => b.box(0.12, 0.95, 0.12, C('#a8803c')));
        });
        b.at({ z: 1.1 }, () => { b.box(0.55, 0.72, 0.1, p.DARK_WOOD); for (const s of [-1.3, 1.3]) b.at({ x: s, y: 0.25 }, () => b.box(0.35, 0.3, 0.08, p.LIGHT_WINDOW, { kind: KIND.window })); });
        b.at({ z: 1.7, y: 0.4 }, () => b.flame(0, [1, 0.5, 0.16]));
      };
      kit.put(-10.4, -6.8, longhouse, { ry: 0.95 }, 2.6);
      kit.put(-11.4, -1.4, longhouse, { ry: 1.35, s: 0.8 }, 2.2);
      const rune = (h: number): void => {
        b.extrude([[-0.42, -0.2], [0.42, -0.2], [0.46, h * 0.7], [0.2, h], [-0.25, h * 0.94], [-0.45, h * 0.66]], 0.28, stone);
        for (let i = 0; i < 4; i++) b.at({ y: h * (0.18 + i * 0.17), z: 0.15 }, () => { b.box(0.05, h * 0.13, 0.03, [0.2, 1.6, 0.9], { glow: 1 }); b.at({ x: 0.08, y: h * 0.06, rz: i % 2 ? 0.8 : -0.8 }, () => b.box(0.04, h * 0.09, 0.03, [0.2, 1.6, 0.9], { glow: 1 })); });
      };
      kit.put(-7.5, -4.4, () => rune(1.9), { ry: 0.7, y: 0.4 });
      kit.put(-8, 1.6, () => rune(1.4), { ry: 0.9, y: 0.3 });
      kit.put(-7.4, 4.8, () => rune(1), { ry: 0.6, y: 0.3 });
      for (let i = 0; i < 6; i++) b.at({ x: 0.6, z: -6.2 - i * 0.42, y: -0.62 }, () => b.box(1.5, 0.1, 0.36, p.vary(b, p.WOOD), { kind: KIND.planks }));
      for (const x of [-0.2, 1.4]) for (const z of [-6.4, -8.2]) b.at({ x, z, y: -1.8 }, () => b.box(0.16, 1.7, 0.16, p.DARK_WOOD));
      kit.scatter(34, { tall: true, room: 0.8 }, () => p.pine(b, b.between(1.8, 3.2), green, b.between(0, 0.45)));
      kit.scatter(16, { room: 0.7, wet: true }, () => b.at({ y: 1.2 }, () => p.rock(b, b.between(0.3, 0.7), stone, C('#7f8d6a'))));
      kit.scatter(26, { room: 0.4 }, () => p.grass(b, 0.5, C('#6b7d4a')));
      kit.scatter(12, { room: 0.6 }, () => p.rocks(b, 0.34, stone, C('#8a9a76')));
    },
  },
  palacio: {
    name: 'Palacio de los faroles', note: 'Cúpulas doradas, estanques con lotos y farolillos que suben',
    opening: { name: 'Defensa india de rey', line: 'd4 Nf6 c4 g6', rest: 'Nc3 Bg7 e4 d6 Nf3 O-O' },
    light: light([-0.7, 0.75, 0.15], '#ffb98a', 1.6, '#7f78c8', 0.9, '#7d5a55', '#3a2050', 0.98), fog: [12, 20],
    liquid: { kind: 0, y: -0.72, shallow: C('#5a7fb0'), deep: C('#2b2a6b'), foam: C('#f3c9d8') },
    height: around((x, z) => (Math.abs(x) > 6.9 && Math.abs(x) < 9.6 && z > -7.4 && z < 5.4 ? -1.7 : z > 6.8 ? -0.5 : -0.38), 6, 6.8),
    ground: (x, z) => mix(C('#b98d74'), C('#8f6670'), fbm(x * 0.7, z * 0.7)), groundFinish: { kind: KIND.paving, gloss: 0.5 },
    motes: [{ color: [1.3, 0.75, 0.25], count: 60, size: 0.07, rise: 0.12, drift: 0.7, bright: true, blink: true }, { color: [1, 0.55, 0.7], count: 34, size: 0.11, rise: -0.28, drift: 1 }],
    tiles: 'palacio', figures: 'faraon',
    build: (kit) => {
      const { b } = kit;
      const [marble, gold, teal, rose] = [C('#f3dccb'), [0.9, 0.52, 0.14] as Vec, C('#2a8c92'), C('#b5485c')];
      podium(kit, marble, gold, { kind: KIND.ashlar, gloss: 0.5 }, (x, z) => {
        for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) b.at({ x: dx * 0.36, z: dz * 0.36 }, () => b.cone(0.06, z < 0 ? 1.15 : 0.55, marble, { gloss: 0.5 }, 8, 0.05));
        b.at({ y: z < 0 ? 1.15 : 0.55 }, () => { b.box(1.02, 0.1, 1.02, gold, { gloss: 1 }); b.at({ y: 0.1 }, () => p.dome(b, 0.36, x < 0 ? teal : rose, gold)); });
        b.at({ y: 0.3 }, () => b.flame(0, [1, 0.6, 0.25]));
      });
      const pavilion = (w: number, h: number, color: Vec, big: number): void => {
        b.box(w + 0.7, 0.35, w * 0.7 + 0.7, marble, { gloss: 0.4 });
        b.at({ y: 0.35 }, () => {
          b.at({ z: w * 0.32 }, () => p.arcade(b, 3, w / 3, h, marble, { gloss: 0.3 }, 0.6, 0.3));
          b.at({ z: -w * 0.05 }, () => b.box(w * 0.96, h, w * 0.55, mix(marble, rose, 0.45)));
          for (let i = -1; i <= 1; i++) b.at({ x: i * w / 3, z: w * 0.235 }, () => b.box(w * 0.2, h * 0.7, 0.06, [1, 0.55, 0.18], { kind: KIND.window }));
          b.at({ y: h }, () => {
            b.box(w + 0.35, 0.2, w * 0.78, gold, { gloss: 1 });
            b.at({ y: 0.2 }, () => { b.cone(big, big * 0.4, marble, { gloss: 0.4 }, 18, big * 0.95); b.at({ y: big * 0.4 }, () => p.dome(b, big, color, gold)); });
            for (const s of [-1, 1]) b.at({ x: s * w * 0.42, y: 0.2 }, () => p.dome(b, big * 0.4, s < 0 ? rose : teal, gold));
          });
        });
      };
      kit.put(0, -11.4, () => pavilion(5.4, 2.1, gold, 1.3), {}, 3.4);
      kit.put(-7.4, -11.4, () => pavilion(3.2, 1.6, teal, 0.8), { ry: 0.25 }, 2.2);
      kit.put(7.4, -11.4, () => pavilion(3.2, 1.6, rose, 0.8), { ry: -0.25 }, 2.2);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 9; i++) kit.put(s * (8.2 + b.between(-0.9, 0.9)), 4.4 - i * 1.3, () => b.at({ y: 1 }, () => {
          b.lathe([[0, 0], [0.3, 0], [0, 0.04]], C('#3f8a5a'), {}, 9);
          if (i % 2) for (let k = 0; k < 7; k++) b.at({ ry: k * 0.9, y: 0.05 }, () => b.at({ x: 0.08, rz: -0.55 }, () => b.lathe([[0, 0], [0.05, 0.08], [0, 0.22]], C('#ffb3cc'), { glow: 0.25 }, 5)));
        }), {}, 0);
        for (let i = 0; i < 4; i++) kit.put(s * 10.8, 3.6 - i * 3.2, () => p.palm(b, b.between(2.6, 3.4), C('#4f8a5c')), {}, 1);
        kit.put(s * 4, -7.6, () => p.fountain(b, 0.8, marble, C('#9fd0f0'), { gloss: 0.5 }), {}, 1);
        for (let i = 0; i < 3; i++) kit.put(s * 6.4, 2.4 - i * 3.6, () => p.lantern(b, 1.4, gold, [1, 0.55, 0.2]), {}, 0.4);
        kit.put(s * 7, 6.6, () => p.pot(b, 0.85, teal, () => p.bush(b, 0.6, C('#4f8a5c'), C('#ff7a9c'))));
      }
      for (let i = 0; i < 12; i++) {
        const [x, z, turn] = [(b.between(-1, 1)) * 10, b.between(-12, -5.5), b.between(0, 30)];
        const side = Math.abs(x) < 6.6 && z > -7 ? (x < 0 ? -7.6 : 7.6) : x;
        kit.move((m) => { m.lathe([[0, 0], [0.13, 0], [0.19, 0.34], [0.1, 0.42], [0, 0.42]], [1.6, 0.7, 0.2], { glow: 1.1 }, 8); m.lathe([[0.135, 0], [0.15, 0.03], [0.135, 0.05]], gold); },
          (t) => ({ x: side + 0.3 * Math.sin(t * 0.3 + turn), z: z + 0.2 * Math.cos(t * 0.25 + turn), y: ((t * 0.22 + turn) % 6.5) - 0.3, rz: 0.08 * Math.sin(t + turn) }));
      }
    },
  },
  selva: {
    name: 'Ruinas de la selva', note: 'Un templo perdido junto al río, con antorchas y tótems',
    light: light([-0.55, 1, 0.3], '#ffe9b0', 2.5, '#8fc0c8', 0.85, '#6f7a42', '#24402f', 0.95), fog: [12, 19],
    liquid: { kind: 0, y: -0.95, shallow: C('#3fa79a'), deep: C('#0f4a5c'), foam: C('#e4fff6') },
    height: around((x, z) => {
      const river = Math.abs(z + 9.2 + 1.3 * Math.sin(x * 0.35)) - 1.2;
      const river2 = Math.abs(x - 9.2 - Math.sin(z * 0.5)) - 1;
      return 0.25 + 1.5 * smooth(0.45, 0.8, fbm(x * 0.35, z * 0.35)) + smooth(-10.5, -14, z) * 1.6 - 2.3 * Math.max(smooth(1, -0.2, river), smooth(0.9, -0.2, river2) * smooth(-9, -7, z));
    }),
    ground: layers(C('#6f9a3c'), C('#a3ad4a'), C('#7a5c44')),
    motes: [{ color: [1, 0.95, 0.45], count: 60, size: 0.06, rise: 0.05, drift: 0.7, bright: true, blink: true }, { color: [0.45, 0.65, 0.15], count: 30, size: 0.13, rise: -0.4, drift: 1.2 }],
    tiles: 'ruina', figures: 'piedra',
    build: (kit) => {
      const { b } = kit;
      const [stone, moss, leaf] = [C('#a88f70'), C('#6f9a3c'), C('#4a8a32')];
      podium(kit, stone, C('#7d6a50'), { kind: KIND.ashlar }, () => p.brazier(b, 0.95, C('#8a7358')));
      kit.put(-0.2, -12.6, () => {
        for (let i = 0; i < 5; i++) b.at({ y: i * 0.62 }, () => b.box(6.4 - i * 1.15, 0.64, 3.8 - i * 0.62, p.vary(b, stone, 0.08), { kind: KIND.ashlar }, 0.07));
        for (let i = 0; i < 10; i++) b.at({ z: 2.3 - i * 0.17, y: i * 0.31 }, () => b.box(1.4, 0.32, 0.4, C('#bda585')));
        b.at({ y: 3.1 }, () => { b.box(1.5, 1, 1.1, stone, { kind: KIND.ashlar }); b.at({ z: 0.54 }, () => b.box(0.55, 0.7, 0.06, [0.15, 1.1, 0.8], { kind: KIND.window })); b.at({ y: 1 }, () => b.box(2, 0.25, 1.5, C('#8a7358'))); });
      }, {}, 3.6);
      const totem = (): void => { for (let i = 0; i < 3; i++) b.at({ y: i * 0.72 }, () => {
        b.box(0.75 - i * 0.06, 0.7, 0.7 - i * 0.06, i % 2 ? C('#b59a78') : stone, {}, 0.09);
        for (const s of [-1, 1]) b.at({ x: s * 0.17, y: 0.4, z: 0.33 }, () => b.box(0.15, 0.13, 0.08, [0.2, 1.5, 1.1], { glow: 0.8 }));
        b.at({ y: 0.14, z: 0.33 }, () => b.box(0.4, 0.12, 0.1, C('#5a4736')));
      }); };
      kit.put(-7.4, -5, totem, { ry: 0.6 }); kit.put(7.4, -6, totem, { ry: -0.6 });
      kit.put(-8.2, 2.6, () => p.column(b, 2.6, stone, C('#8a7358'), true)); kit.put(-7.2, 5.2, () => p.column(b, 2, stone, C('#8a7358'), true));
      kit.put(7.2, 3.6, () => p.column(b, 2.4, stone, C('#8a7358'), true)); kit.put(-9.8, -0.6, () => p.column(b, 2.8, stone, C('#8a7358')));
      kit.put(-9.8, 4.6, () => b.at({ rz: 1.5, y: 0.3 }, () => p.column(b, 2.4, stone, stone, true)));
      kit.scatter(18, { tall: true, room: 1.1 }, () => p.tree(b, b.between(2.4, 3.6), leaf));
      kit.scatter(9, { tall: true, room: 0.9 }, () => p.palm(b, b.between(2.3, 3.2)));
      kit.scatter(26, { room: 0.7 }, () => p.bush(b, b.between(0.4, 0.7), leaf, b.random() < 0.35 ? C('#ff5a8a') : undefined));
      kit.scatter(18, { room: 0.7 }, () => p.rocks(b, b.between(0.25, 0.5), C('#8f7d6a'), moss));
      kit.scatter(80, { room: 0.3 }, () => p.grass(b, b.between(0.35, 0.6), C('#6f9a34'), C('#b8c858')));
      kit.scatter(10, { room: 0.4, wet: true }, () => b.at({ y: 1.1 }, () => p.rock(b, 0.35, C('#7d7468'), moss)));
      for (let i = 0; i < 18; i++) b.at({ x: (b.random() < 0.5 ? -1 : 1) * b.between(4.4, 5.3), z: b.between(-4.6, 4.2), y: 0.04 }, () => p.grass(b, 0.3, C('#6f9a34'), C('#a8c050')));
    },
  },
  cielo: {
    name: 'Islas del cielo', note: 'Un templo flotante sobre un mar de nubes',
    light: light([-0.5, 1, 0.5], '#ffe9c0', 1.9, '#9cc0ff', 0.85, '#b0a4cc', '#8db8ea', 0.78), fog: [13, 21],
    liquid: { kind: 2, y: -3.2, shallow: C('#ffffff'), deep: C('#7fb0e6'), foam: [0.5, 0.42, 0.36] },
    height: (x, z) => {
      const r = Math.hypot(x * 0.93, z * 0.93) + 0.9 * (fbm(x * 0.6 + 3, z * 0.6) - 0.5);
      return lerp(-0.45 + 0.35 * fbm(x, z) * smooth(6, 7, edge(x, z)), -7, smooth(8.1, 8.9, r));
    },
    ground: layers(C('#7fb84e'), C('#b9d05c'), C('#b59a86')),
    motes: [{ color: [1, 0.95, 0.7], count: 80, size: 0.07, rise: 0.15, drift: 0.8, bright: true, blink: true }],
    tiles: 'nubes', figures: 'faraon',
    build: (kit) => {
      const { b } = kit;
      const [marble, gold] = [C('#f8f1e2'), [0.95, 0.6, 0.18] as Vec];
      podium(kit, marble, gold, { kind: KIND.ashlar, gloss: 0.4 }, (_x, z) => { if (z < 0) p.column(b, 2, marble, gold); else p.pot(b, 0.75, gold, () => p.bush(b, 0.55, C('#5fa044'), C('#ffffff'))); });
      kit.put(0, -7, () => {
        for (let i = 0; i < 3; i++) b.at({ y: i * 0.16 }, () => b.box(5.4 - i * 0.4, 0.17, 1.9 - i * 0.25, marble));
        b.at({ y: 0.48 }, () => {
          for (let i = 0; i < 6; i++) b.at({ x: -2 + i * 0.8 }, () => p.column(b, 2.1, marble, gold));
          b.at({ y: 2.1 }, () => { b.box(5, 0.3, 1.1, marble); b.at({ y: 0.3 }, () => { b.extrude([[-2.5, 0], [0, 0.95], [2.5, 0]], 0.9, marble); b.at({ y: 0.2, z: 0.47 }, () => b.ball(0.24, gold, { gloss: 1, glow: 0.3, squash: 1 })); }); });
        });
      }, {}, 2.8);
      const island = (radius: number, inside: (m: Builder) => void) => (m: Builder): void => {
        m.grid(Array.from({ length: 9 }, (_, j) => Array.from({ length: 16 }, (_, i): Vec => {
          const [t, a] = [j / 8, (i / 16) * Math.PI * 2];
          const wobble = 0.8 + 0.4 * noise(Math.cos(a) * 1.5 + radius * 9, Math.sin(a) * 1.5, t * 3);
          const r = t < 0.2 ? radius * (t / 0.2) : radius * (1 - (t - 0.2) / 0.8) ** 0.7;
          return [r * wobble * Math.cos(a), t < 0.2 ? 0.05 : -(t - 0.2) * radius * 2.1 * wobble, r * wobble * Math.sin(a)];
        })), (_x, y) => (y > -0.12 ? C('#8cc152') : mix(C('#b59a86'), C('#7a6474'), clamp(-y / radius / 1.6))), { flat: true });
        m.at({ y: 0.02 }, () => inside(m));
      };
      const places: [number, number, number, number, (m: Builder) => void][] = [
        [-10.4, -7.5, -0.4, 1.9, (m) => { p.tree(m, 2.4, C('#f0a8c4')); m.at({ x: 1, z: 0.5 }, () => p.bush(m, 0.45, C('#6fb04a'), C('#fff'))); }],
        [10.6, -8.2, 0.2, 2, (m) => { p.tower(m, 0.6, 2, marble, C('#4a8ad0')); m.at({ x: -1, z: 0.6 }, () => p.tree(m, 1.5, C('#7fbf50'))); }],
        [-11.8, -0.6, -1.4, 1.5, (m) => p.crystal(m, 1.7, C('#6fd0ff'))],
        [11.4, 0.4, -1.1, 1.5, (m) => p.tree(m, 2, C('#f3c4d8'))],
        [-10.6, 5.2, -2, 1.2, (m) => p.crystal(m, 1.1, C('#ffc46f'))],
        [10.4, 6, -2, 1.1, (m) => p.bush(m, 0.7, C('#6fb04a'), C('#ffd23c'))],
        [3.2, -13, -0.8, 1.5, (m) => p.column(m, 2, marble, gold, true)],
      ];
      places.forEach(([x, z, y, r, inside], i) => kit.move(island(r, inside), (t) => ({ x, z, y: y + 0.18 * Math.sin(t * 0.45 + i * 1.7), ry: 0.06 * Math.sin(t * 0.2 + i) })));
      for (const s of [-1, 1]) {
        kit.move((m) => { m.at({ y: -0.5 }, () => m.lathe([[0, 0], [0.22, 0.45], [0, 1]], C('#7fe0ff'), { kind: KIND.crystal, flat: true, gloss: 1 }, 6)); }, (t) => ({ x: s * 6.9, z: -3.4, y: 1.3 + 0.14 * Math.sin(t * 1.1 + s), ry: t * 0.6 }));
        kit.put(s * 6.9, -3.4, () => { b.prism(b.polygon(8, 0.55), 0.5, marble, { gloss: 0.4 }); });
        kit.put(s * 7, 1.6, () => p.tree(b, 1.8, C('#f0a8c4')), {}, 0.9);
      }
      const near = (x: number, z: number): boolean => Math.hypot(x, z) < 8.1;
      kit.scatter(60, { room: 0.3, where: near }, () => p.flowers(b, 0.42, [C('#ffffff'), C('#ffd23c'), C('#ff9ac0')], C('#7fb84e')));
      kit.scatter(10, { room: 0.5, where: near }, () => p.bush(b, 0.42, C('#5fa044'), C('#ffffff')));
    },
  },
  abismo: {
    name: 'Fondo del mar', note: 'Corales, algas, un barco hundido y luz que baila en la arena',
    light: light([-0.3, 1, 0.25], '#a8ecff', 1.35, '#3a8fc0', 0.85, '#2a6078', '#0a3f5e', 0.98), fog: [11, 19], caustic: 1.1,
    height: around((x, z) => -0.2 + 0.9 * fbm(x * 0.35, z * 0.35) + 2.6 * smooth(0.55, 0.85, fbm(x * 0.28 + 9, z * 0.28)) - Math.min(0, z + 9) * 0.16),
    ground: layers(C('#e3cf9c'), C('#c9b48a'), C('#5d7a80')),
    motes: [{ color: [0.6, 0.95, 1.1], count: 120, size: 0.08, rise: 0.7, drift: 0.35, bright: true }, { color: [0.9, 0.9, 0.7], count: 60, size: 0.035, rise: 0.02, drift: 0.6, bright: true }],
    tiles: 'coral', figures: 'nacar',
    build: (kit) => {
      const { b } = kit;
      const corals = [C('#ff6a5c'), C('#ff9a4a'), C('#e85ab0'), C('#9a6af0'), C('#ffd05a')];
      const any = (): Vec => corals[Math.floor(b.random() * corals.length)]!;
      const stone = C('#8fa8a4');
      podium(kit, stone, C('#d8b45a'), { kind: KIND.ashlar }, (x) => {
        for (const s of [-1, 1]) b.at({ rx: s * 0.42, z: s * 0.12 }, () => b.lathe([[0, 0], [0.3, 0.08], [0.46, 0.3], [0.4, 0.42], [0, 0.2]], x < 0 ? C('#ffc9c0') : C('#d8c4f4'), { gloss: 0.8, flat: true }, 12));
        b.at({ y: 0.42 }, () => { b.ball(0.2, C('#fff4ec'), { gloss: 1.4, glow: 0.25 }); b.flame(0, [0.5, 0.9, 1]); });
      });
      kit.put(4.4, -10.4, () => b.at({ rz: 0.32, rx: -0.12, y: 0.5 }, () => p.boat(b, 6.4, C('#4f7a80'))), { ry: 0.35 }, 3);
      kit.put(-4.2, -8.8, () => { p.column(b, 2.7, stone, stone); b.at({ x: 1.7, z: -0.3 }, () => p.column(b, 2.9, stone, stone, true)); b.at({ x: -1.6, z: -0.2 }, () => p.column(b, 2.7, stone, stone)); b.at({ x: -0.8, y: 2.7, z: -0.1 }, () => b.box(2.6, 0.34, 0.7, stone)); }, { ry: 0.12 }, 2.4);
      kit.put(-7.6, 3.4, () => {
        b.box(1.1, 0.5, 0.7, p.WOOD, { kind: KIND.planks }); b.at({ y: 0.5, z: -0.33, rx: -1 }, () => b.box(1.1, 0.12, 0.7, p.WOOD, { kind: KIND.planks }));
        for (let i = 0; i < 16; i++) b.at({ x: b.between(-0.42, 0.42), z: b.between(-0.2, 0.25), y: 0.5 }, () => b.ball(0.1, [0.95, 0.6, 0.12], { detail: 6, gloss: 1, glow: 0.2, squash: 0.6 }));
        b.at({ y: 0.7 }, () => b.flame(0, [1, 0.75, 0.25]));
      }, { ry: 0.6 });
      kit.put(7.6, 4.2, () => { b.at({ rz: 0.5, y: 0.1 }, () => { b.cone(0.09, 1.7, C('#5c6f74'), { gloss: 0.4 }, 7, 0.07); for (const s of [-1, 1]) b.at({ y: 0.1 }, () => b.tube([[0, 0, 0, 0.1], [s * 0.4, 0.12, 0, 0.09], [s * 0.66, 0.5, 0, 0.05]], C('#5c6f74'))); b.at({ y: 1.45 }, () => b.box(0.8, 0.1, 0.1, C('#5c6f74'))); }); }, { ry: -0.3 });
      kit.scatter(40, { room: 0.6, tall: true }, () => p.coral(b, b.between(0.9, 1.9), any()));
      kit.scatter(22, { room: 0.5 }, () => p.coral(b, b.between(0.45, 0.7), any()));
      kit.scatter(26, { room: 0.5, tall: true }, () => p.kelp(b, b.between(1.6, 3), C('#1f7a5a')));
      kit.scatter(20, { room: 0.6 }, () => p.rocks(b, b.between(0.25, 0.5), C('#5d7f86'), C('#7fae98')));
      kit.scatter(18, { room: 0.35 }, () => b.at({ y: 0.05 }, () => { for (let i = 0; i < 5; i++) b.at({ ry: i * 1.257 }, () => b.at({ x: 0.12, rz: -1.45 }, () => b.lathe([[0, 0], [0.07, 0.05], [0, 0.3]], C('#ff8a5c'), {}, 6))); }));
      for (let school = 0; school < 3; school++) for (let i = 0; i < 6; i++) {
        const [r, y, lag] = [9 + school * 1.2, 1.1 + school * 0.6 + b.between(0, 0.5), i * 0.09 + school * 2.1 + b.between(0, 0.05)];
        const color = corals[school * 2]!;
        kit.move((m) => { m.at({ sx: 1.7, sz: 0.55 }, () => m.ball(0.15, color, { gloss: 0.7, detail: 8, glow: 0.1 })); m.at({ x: -0.32 }, () => m.extrude([[0.1, 0], [-0.13, 0.13], [-0.07, 0], [-0.13, -0.13]], 0.03, color)); },
          (t) => { const a = t * 0.16 * (school % 2 ? -1 : 1) + lag * (school % 2 ? -1 : 1); return { x: Math.cos(a) * r, z: Math.sin(a) * r * 0.85 - 2.5, y: y + 0.1 * Math.sin(t * 2 + i), ry: -a + (school % 2 ? Math.PI / 2 : -Math.PI / 2) + 0.18 * Math.sin(t * 6 + i) }; });
      }
    },
  },
  desierto: {
    name: 'Oasis del faraón', note: 'Pirámides, obeliscos y palmeras junto al agua',
    light: light([-0.7, 0.85, 0.3], '#ffdba0', 2.4, '#8fb4ee', 0.8, '#b98a58', '#d6a468', 0.8), fog: [12, 20],
    liquid: { kind: 0, y: -0.78, shallow: C('#4fc4b8'), deep: C('#14708c'), foam: C('#ffffff') },
    height: around((x, z) => 0.15 + 0.55 * Math.sin(x * 0.5 + z * 0.35 + 1.3 * noise(x * 0.3, z * 0.3)) + 0.5 * fbm(x * 0.3, z * 0.3) - 2.1 * smooth(3.1, 1.8, Math.hypot((x - 9.2) * 0.9, (z + 1.5) * 0.62))),
    ground: (x, z) => mix(mix(C('#e9c07c'), C('#d9a55e'), 0.5 + 0.5 * Math.sin((x * 1.1 + z * 2.6 + 2 * noise(x * 0.5, z * 0.5)) * 2.6)), C('#7f9a4a'), 0.75 * smooth(3.9, 2.9, Math.hypot((x - 9.2) * 0.9, (z + 1.5) * 0.62))),
    motes: [{ color: [1, 0.85, 0.55], count: 110, size: 0.045, rise: 0.03, drift: 2.2, bright: true }],
    tiles: 'desierto', figures: 'faraon',
    build: (kit) => {
      const { b } = kit;
      const [sand, gold, blue] = [C('#dcb57a'), [0.95, 0.6, 0.18] as Vec, C('#2a55a4')];
      podium(kit, sand, blue, { kind: KIND.ashlar }, (_x, z) => {
        if (z > 0) return p.brazier(b, 0.8, gold);
        b.box(0.62, 2.3, 0.62, sand, { kind: KIND.ashlar }, 0.05, 0.72);
        b.at({ y: 2.3 }, () => b.prism(b.polygon(4, 0.33, Math.PI / 4), 0.45, gold, { gloss: 1 }, 0.01, 0.05));
      });
      const pyramid = (size: number): void => { const n = 11; for (let i = 0; i < n; i++) b.at({ y: i * size * 0.066 }, () => b.box(size * (1 - i / n), size * 0.068, size * (1 - i / n), i > n - 3 ? gold : p.vary(b, sand, 0.06), { kind: i > n - 3 ? 0 : KIND.ashlar, gloss: i > n - 3 ? 1 : 0 }, 0.03)); };
      kit.put(-4.4, -12.2, () => pyramid(6), { ry: 0.3, y: -0.4 }, 3.6);
      kit.put(3.4, -13.6, () => pyramid(4.4), { ry: 0.3, y: -0.4 }, 2.8);
      // Esfinge que guarda el camino.
      kit.put(-8.6, -3.4, () => {
        b.box(1.5, 0.3, 3.4, sand, { kind: KIND.ashlar });
        b.at({ y: 0.3 }, () => {
          b.at({ z: -0.3 }, () => b.box(1, 0.95, 2, C('#cfa468'), {}, 0.22));
          for (const s of [-1, 1]) { b.at({ x: s * 0.36, z: 1.1 }, () => b.box(0.3, 0.32, 1.1, C('#cfa468'), {}, 0.1)); b.at({ x: s * 0.52, z: -0.8 }, () => b.box(0.32, 0.6, 0.9, C('#cfa468'), {}, 0.15)); }
          b.at({ z: 0.62, y: 0.7 }, () => {
            b.extrude([[-0.52, 0], [-0.4, 0.8], [-0.2, 1.02], [0.2, 1.02], [0.4, 0.8], [0.52, 0]], 0.42, blue, { gloss: 0.5 });
            for (let i = 0; i < 4; i++) b.at({ y: 0.12 + i * 0.2 }, () => b.box(0.98 - i * 0.1, 0.06, 0.46, gold, { gloss: 1 }));
            b.at({ y: 0.5, z: 0.2 }, () => b.at({ sx: 0.85 }, () => b.ball(0.3, C('#d9b070'), { detail: 10 })));
            b.at({ y: 0.98, z: 0.2 }, () => b.box(0.09, 0.22, 0.12, gold, { gloss: 1 }));
          });
        });
      }, { ry: 0.55 }, 2.2);
      kit.scatter(14, { tall: true, room: 0.8, where: (x, z) => Math.hypot((x - 9.2) * 0.9, (z + 1.5) * 0.62) < 4.6 }, () => p.palm(b, b.between(2.2, 3.4)));
      kit.scatter(36, { room: 0.3, where: (x, z) => Math.hypot((x - 9.2) * 0.9, (z + 1.5) * 0.62) < 3.8 }, () => p.grass(b, 0.55, C('#6f9a3c'), C('#b8c860')));
      const cactus = (h: number): void => { const g = p.vary(b, C('#4f8a4a')); b.cone(h * 0.14, h, g, {}, 10, h * 0.12); b.at({ y: h }, () => b.ball(h * 0.12, g, { detail: 7 })); for (const s of [-1, 1]) b.tube([[0, h * 0.4, 0, h * 0.07], [s * h * 0.3, h * 0.42, 0, h * 0.08], [s * h * 0.33, h * 0.75, 0, h * 0.07], [s * h * 0.33, h * 0.8, 0, 0.01]], g); b.at({ y: h * 1.1 }, () => b.ball(h * 0.06, C('#ff5a8a'), { detail: 5 })); };
      kit.scatter(9, { tall: true, room: 0.9, where: (x) => x < 5 }, () => cactus(b.between(0.9, 1.5)));
      kit.put(-7.6, 3.6, () => p.column(b, 2, sand, blue, true)); kit.put(-8.8, 1.6, () => p.column(b, 2.6, sand, blue, true));
      kit.put(6.7, 5.8, () => { for (const [x, s] of [[0, 0.9], [0.7, 0.65], [-0.55, 0.6]] as const) b.at({ x, z: x * 0.3 }, () => b.lathe([[0, 0], [0.16 * s, 0], [0.34 * s, 0.4 * s], [0.14 * s, 0.75 * s], [0.2 * s, 0.86 * s], [0, 0.82 * s]], s > 0.8 ? blue : C('#c4703f'), { gloss: 0.5 }, 14)); });
      kit.scatter(18, { room: 0.6 }, () => p.rock(b, b.between(0.2, 0.42), C('#c99c62')));
    },
  },
  cristal: {
    name: 'Gruta de cristal', note: 'Amatistas gigantes, setas luminosas y un lago que brilla',
    light: light([0.25, 1, 0.3], '#c9a8ff', 0.95, '#5f4aa8', 0.95, '#1f5a7a', '#120a2a', 1.25), fog: [11, 18],
    liquid: { kind: 0, y: -0.9, shallow: [0.1, 0.95, 1.05], deep: [0.03, 0.12, 0.5], foam: C('#c9fbff') },
    height: around((x, z) => -0.35 + 1.1 * fbm(x * 0.45, z * 0.45) - 2.2 * smooth(0.5, 0.36, fbm(x * 0.24 + 2, z * 0.24 + 6)) + 3.6 * smooth(9.8, 13.5, Math.hypot(x, z * 0.95 + 0.6)) * (0.5 + fbm(x * 0.7, z * 0.7))),
    ground: layers(C('#4a3f6a'), C('#655a8c'), C('#2f2748')),
    motes: [{ color: [0.7, 0.45, 1.4], count: 110, size: 0.075, rise: 0.12, drift: 0.8, bright: true, blink: true }, { color: [0.2, 1, 1.1], count: 60, size: 0.06, rise: 0.2, drift: 0.7, bright: true, blink: true }],
    tiles: 'cristal', figures: 'cristal',
    build: (kit) => {
      const { b } = kit;
      const [violet, cyan, pink] = [C('#8a4af0'), C('#36c8f0'), C('#f05ac8')];
      podium(kit, C('#5a4f7d'), [0.5, 0.25, 1.1], { kind: KIND.ashlar, gloss: 0.4 }, (x, z) => { p.crystal(b, z < 0 ? 1.7 : 1, x * z > 0 ? violet : cyan, 6); b.at({ y: 0.7 }, () => b.flame(0, x * z > 0 ? [0.6, 0.3, 1] : [0.2, 0.8, 1])); });
      for (const [x, z, h, color] of [[-8.6, -7.8, 4.2, violet], [8.4, -8.4, 4.6, pink], [0.4, -11.6, 5, cyan], [-10.6, -1.8, 3.2, pink], [10.8, -1.6, 3.4, violet], [-4.4, -10.2, 3, cyan], [5, -11.4, 3.2, violet]] as const) {
        kit.put(x, z, () => { p.crystal(b, h, color, 9); b.at({ y: 1, z: 1 }, () => b.flame(0, [color[0] * 1.3 + 0.1, color[1] * 1.3 + 0.1, color[2] * 1.3])); }, { y: -0.2 }, 1.7);
      }
      kit.scatter(26, { room: 0.7, tall: true }, () => p.crystal(b, b.between(0.8, 1.9), [violet, cyan, pink][Math.floor(b.random() * 3)]!, 5));
      kit.scatter(16, { room: 0.5 }, () => p.crystal(b, b.between(0.35, 0.6), [violet, cyan][Math.floor(b.random() * 2)]!, 4));
      kit.scatter(24, { room: 0.6 }, () => { p.mushroom(b, b.between(0.5, 0.95), b.random() < 0.5 ? [0.1, 0.75, 0.85] : [0.8, 0.2, 0.75], 0.5); b.at({ x: 0.35, z: 0.2 }, () => p.mushroom(b, 0.35, [0.1, 0.75, 0.85], 0.5)); });
      kit.scatter(8, { room: 1, tall: true }, () => p.mushroom(b, b.between(1.6, 2.5), [0.35, 0.18, 0.9], 0.45));
      kit.scatter(26, { room: 0.6 }, () => p.rocks(b, b.between(0.25, 0.55), C('#4a4068'), C('#6a5f94')));
    },
  },
  castillo: {
    name: 'Castillo encantado', note: 'Tumbas, calabazas y fuegos fatuos bajo la luna',
    light: light([0.6, 0.85, -0.25], '#a8c4ff', 1.25, '#4f5a92', 0.95, '#3a3548', '#121327', 1.18), fog: [11, 19],
    height: around((x, z) => 0.1 + 0.8 * fbm(x * 0.4, z * 0.4) - Math.min(0, z + 8) * 0.2),
    ground: layers(C('#4b5a40'), C('#5f5a48'), C('#4a4652')),
    motes: [{ color: [0.3, 1.2, 0.6], count: 60, size: 0.11, rise: 0.16, drift: 1.2, bright: true, blink: true }, { color: [0.75, 0.4, 0.12], count: 36, size: 0.12, rise: -0.35, drift: 1.4 }],
    tiles: 'cripta', figures: 'espectro',
    build: (kit) => {
      const { b } = kit;
      const [stone, green] = [C('#777c8c'), [0.25, 1, 0.5] as Vec];
      podium(kit, stone, C('#4a3f58'), { kind: KIND.ashlar }, (_x, z) => (z < 0 ? p.brazier(b, 1, C('#4a4658'), green) : p.pumpkin(b, 1)));
      kit.put(0.4, -12, () => {
        b.box(5, 2.6, 2.4, stone, { kind: KIND.ashlar });
        for (let i = 0; i < 7; i++) b.at({ x: -2.2 + i * 0.73, y: 2.55, z: 1.05 }, () => b.box(0.42, 0.45, 0.35, stone));
        for (const [x, z, r, h] of [[-2.7, 0.8, 0.85, 3.9], [2.7, 0.8, 0.85, 3.5], [0.3, -0.6, 1.05, 4.9], [-1.5, -0.8, 0.55, 4.4]] as const) b.at({ x, z }, () => p.tower(b, r, h, C('#80859a'), C('#3f3560'), [1, 0.7, 0.2]));
        b.at({ z: 1.22 }, () => { b.extrude([[-0.6, 0], [0.6, 0], [0.6, 1], [0.42, 1.4], [0, 1.65], [-0.42, 1.4], [-0.6, 1]], 0.12, p.DARK_WOOD, { kind: KIND.planks }); for (const s of [-1.5, 1.5]) b.at({ x: s, y: 1.2 }, () => b.box(0.35, 0.6, 0.08, [1, 0.7, 0.2], { kind: KIND.window })); });
      }, {}, 3.8);
      path(kit, C('#6f7080'), 0.7);
      kit.scatter(30, { room: 0.55 }, () => p.tomb(b, b.between(0.7, 1.05), C('#8a8f9e')));
      kit.scatter(15, { room: 1, tall: true }, () => p.deadTree(b, b.between(2.2, 3.4), C('#4a3f42')));
      kit.scatter(18, { room: 0.5 }, () => p.pumpkin(b, b.between(0.45, 0.8), b.random() < 0.55));
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) kit.put(s * 6.9, 3.6 - i * 2.5, () => {
        for (let k = 0; k < 5; k++) b.at({ z: k * 0.36 - 0.72 }, () => { b.box(0.06, 0.95, 0.06, [0.03, 0.03, 0.04], { gloss: 0.6 }); b.at({ y: 0.95 }, () => b.cone(0.07, 0.17, [0.03, 0.03, 0.04], { gloss: 0.6 }, 4)); });
        b.at({ y: 0.7 }, () => b.box(0.05, 0.06, 1.8, [0.03, 0.03, 0.04]));
      }, {}, 0.6);
      for (let i = 0; i < 5; i++) {
        const [x, z] = [[-8.6, 0.4], [8.8, -2], [-5.4, -8.6], [6.2, -8.2], [9.4, 3.4]][i] as [number, number];
        kit.move((m) => {
          m.lathe([[0, 0.1], [0.24, 0], [0.27, 0.3], [0.22, 0.62], [0.12, 0.78], [0, 0.82]], [0.75, 0.95, 0.85], { glow: 0.55, sway: 0.4 }, 12);
          for (const s of [-1, 1]) m.at({ x: s * 0.08, y: 0.56, z: 0.19 }, () => m.ball(0.04, [0.01, 0.01, 0.02], { detail: 5 }));
        }, (t) => ({ x: x + 0.5 * Math.sin(t * 0.4 + i * 2), z: z + 0.4 * Math.cos(t * 0.33 + i), y: 0.75 + 0.18 * Math.sin(t * 0.9 + i), ry: 0.5 * Math.sin(t * 0.3 + i) }));
      }
      kit.scatter(50, { room: 0.3 }, () => p.grass(b, 0.45, C('#4f5f3c'), C('#7a7f52')));
      kit.scatter(12, { room: 0.6 }, () => p.rocks(b, 0.32, C('#666a78')));
    },
  },
} satisfies Record<string, Arena>;
export type ArenaName = keyof typeof ARENAS;

export interface BuiltArena { readonly scenery: Float32Array; readonly liquid: Float32Array | null; readonly movers: readonly Mover[]; readonly flames: Builder['flames'] }

/** Levanta un escenario: terreno, líquido, estrado y atrezo. */
export function raise(name: ArenaName): BuiltArena {
  const arena: Arena = ARENAS[name];
  const kit = new Kit(Object.keys(ARENAS).indexOf(name) + 1, arena.height, arena.liquid?.y);
  const [columns, rows] = [170, 146];
  const at = (i: number, j: number): [number, number] => [lerp(-27, 27, i / columns), lerp(-21, 23, j / rows)];
  const e = 0.15;
  // El terreno va el último: lo que tiene encima se dibuja antes y le ahorra esos píxeles.
  arena.build(kit);
  kit.b.grid(Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: columns + 1 }, (_, i): Vec => {
    const [x, z] = at(i, j);
    return [x, arena.height(x, z), z];
  })), (x, y, z) => {
    const steep = Math.hypot(arena.height(x + e, z) - arena.height(x - e, z), arena.height(x, z + e) - arena.height(x, z - e)) / (2 * e);
    return arena.ground(x, z, y, clamp(steep * 0.6));
  }, { kind: KIND.soil, ...arena.groundFinish, oneSided: true }, false, true);
  let liquid: Float32Array | null = null;
  if (arena.liquid) {
    const { y } = arena.liquid;
    const b = new Builder();
    b.grid(Array.from({ length: 131 }, (_, j) => Array.from({ length: 141 }, (_, i): Vec => [lerp(-27, 27, i / 140), y, lerp(-21, 23, j / 130)])),
      (x, _y, z) => [Math.max(0, y - arena.height(x, z)), 0, 0], { oneSided: true }, false, true);
    liquid = b.mesh();
  }
  return { scenery: kit.b.mesh(), liquid, movers: kit.movers, flames: kit.b.flames };
}
