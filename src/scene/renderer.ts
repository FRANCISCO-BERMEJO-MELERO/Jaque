import { ARENAS, FIGURES, HOURS, TILES, raise } from './arenas.ts';
import type { Arena, ArenaName, BuiltArena, FigureName, HourName, TileName } from './arenas.ts';
import { Builder, KIND, STRIDE } from './builder.ts';
import { FLAT_KINDS, drawFlats } from './flat.ts';
import { add, clamp, cross, dot, lerp, multiply, ortho, perspective, pose, smooth, view } from './math.ts';
import type { Mat, Pose, Vec } from './math.ts';
import {
  BLUR_FRAGMENT, FINAL_FRAGMENT, FLAT_FRAGMENT, FLAT_VERTEX, LIQUID_FRAGMENT, PARTICLE_FRAGMENT, PARTICLE_VERTEX, SCREEN_VERTEX, SHADOW_FRAGMENT,
  SHADOW_VERTEX, WORLD_FRAGMENT, WORLD_VERTEX,
} from './shaders.ts';

interface Mesh { readonly vao: WebGLVertexArrayObject; readonly count: number; readonly indexed: boolean; readonly free: () => void }
interface Program { readonly id: WebGLProgram; /** Lanza un error si no se ha podido compilar. */ readonly check: () => void; readonly at: (name: string) => WebGLUniformLocation | null }
interface Placed { readonly mesh: Mesh; readonly model: Mat }
interface Target { readonly fbo: WebGLFramebuffer; readonly texture: WebGLTexture; readonly width: number; readonly height: number }

export interface Speck {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  age: number; readonly life: number; readonly size: number; readonly color: Vec;
  /** 0 brilla sobre lo que tiene detrás; 1 lo tapa. */
  readonly solid: number; readonly gravity: number; readonly drag: number; readonly grow: number;
}
export interface Solid {
  readonly kind: string; readonly color: 'w' | 'b'; readonly place: Pose; readonly hint?: Vec; readonly flash?: number;
}

const FOV = Math.tan((15 * Math.PI) / 180);
const SHADOW = 2048;
/** Contorno de cada bando: el contrario a su tono, para que se recorte sobre cualquier loseta. */
const INK: Readonly<Record<'w' | 'b', Vec>> = { w: [0.02, 0.016, 0.022], b: [0.74, 0.7, 0.62] };

/** Dibuja el escenario, el tablero y las figuras. No sabe nada de ajedrez. */
export class Renderer {
  readonly specks: Speck[] = [];
  readonly canvas: HTMLCanvasElement;
  readonly marks = new Uint8Array(64 * 4);
  tiles: TileName = 'barro';
  figures: FigureName = 'porcelana';
  hour: HourName = 'propia';
  /** Giro y altura de la cámara, en radianes. */
  yaw = 0;
  pitch = 0.78;
  zoom = 1;
  /** Punto del tablero al que mira. */
  lookX = 0;
  lookZ = 0;
  shake = 0;
  quality = 1;
  readonly #gl: WebGL2RenderingContext;
  readonly #world: Program;
  readonly #liquid: Program;
  readonly #shadowing: Program;
  readonly #particles: Program;
  readonly #blur: Program;
  readonly #final: Program;
  readonly #flat: Program;
  readonly #hdr: boolean;
  readonly #board: Mesh;
  readonly #chunk: Mesh;
  readonly #solids = new Map<string, Mesh>();
  readonly #shapes = new Map<string, { readonly points: Float32Array; readonly index: Uint16Array }>();
  readonly #shadowBase: Target;
  readonly #shadowLive: Target;
  readonly #marksTexture: WebGLTexture;
  readonly #glyphs: WebGLTexture;
  readonly #flats: WebGLTexture;
  readonly #cloud: { vao: WebGLVertexArrayObject; buffer: WebGLBuffer };
  readonly #empty: WebGLVertexArrayObject;
  #samples: { fbo: WebGLFramebuffer; buffers: WebGLRenderbuffer[] } | null = null;
  #scene: Target | null = null;
  #glow: [Target, Target] | null = null;
  #before: WebGLTexture | null = null;
  #arena: Arena = ARENAS.patio;
  #built: BuiltArena | null = null;
  #scenery: Mesh | null = null;
  #sea: Mesh | null = null;
  #movers: Mesh[] = [];
  #motes: Speck[] = [];
  #sunView: Mat = pose({});
  #shadowFresh = false;
  /** Lo que se movía al calcular las últimas sombras: mientras no cambie, siguen valiendo. */
  #shadowed: readonly Placed[] = [];
  #drawn: [readonly Solid[], readonly Solid[]] = [[], []];
  #wipe = 1;
  #time = 20;
  #eye: Vec = [0, 10, 10];
  #forward: Vec = [0, -1, 0];
  #up: Vec = [0, 0, -1];
  #matrix: Mat = pose({});

  constructor(canvas: HTMLCanvasElement, figures: ArrayBuffer) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('Este navegador no tiene WebGL 2');
    this.#gl = gl;
    this.#hdr = Boolean(gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float'));
    this.#world = this.#program(WORLD_VERTEX, WORLD_FRAGMENT);
    this.#liquid = this.#program(WORLD_VERTEX, LIQUID_FRAGMENT);
    this.#shadowing = this.#program(SHADOW_VERTEX, SHADOW_FRAGMENT);
    this.#particles = this.#program(PARTICLE_VERTEX, PARTICLE_FRAGMENT);
    this.#blur = this.#program(SCREEN_VERTEX, BLUR_FRAGMENT);
    this.#final = this.#program(SCREEN_VERTEX, FINAL_FRAGMENT);
    this.#flat = this.#program(FLAT_VERTEX, FLAT_FRAGMENT);
    this.#shadowBase = this.#depthTarget();
    this.#shadowLive = this.#depthTarget();
    this.#empty = gl.createVertexArray();
    this.#cloud = { vao: gl.createVertexArray(), buffer: gl.createBuffer() };
    gl.bindVertexArray(this.#cloud.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#cloud.buffer);
    for (const i of [0, 1]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16);
    }

    const b = new Builder(7);
    for (let i = 0; i < 64; i++) {
      const [file, row] = [i & 7, i >> 3];
      b.at({ x: file - 3.5, z: row - 3.5, y: -0.3 }, () => b.box(0.985, 0.3, 0.985, [(file + row) % 2, 0, 0], { kind: KIND.tile }, 0.03));
    }
    this.#board = this.#mesh(b.mesh());
    const c = new Builder(5);
    c.ball(1, [0, 0, 0], { rough: 0.55, detail: 5, flat: true, kind: KIND.figure, glow: 1 });
    this.#chunk = this.#mesh(c.mesh());
    this.#loadFigures(figures);

    this.#marksTexture = this.#texture(8, 8, null, gl.NEAREST);
    const letters = document.createElement('canvas');
    letters.width = 1024;
    letters.height = 64;
    const context = letters.getContext('2d')!;
    context.fillStyle = '#fff';
    context.font = '700 54px Georgia, serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    [...'abcdefgh12345678'].forEach((letter, i) => context.fillText(letter, i * 64 + 32, 34));
    this.#glyphs = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.#glyphs);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, letters);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.#flats = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.#flats);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawFlats(256));
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    // Preguntar por un programa obliga a esperarlo: se hace al final para que se compilen todos a la vez.
    for (const program of [this.#world, this.#liquid, this.#shadowing, this.#particles, this.#blur, this.#final, this.#flat]) program.check();
  }

  // Preparación

  #program(vertex: string, fragment: string): Program {
    const gl = this.#gl;
    const id = gl.createProgram();
    const shaders = ([[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const).map(([type, text]) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      gl.attachShader(id, shader);
      return shader;
    });
    gl.linkProgram(id);
    const known = new Map<string, WebGLUniformLocation | null>();
    return {
      id,
      check: () => {
        if (gl.getProgramParameter(id, gl.LINK_STATUS)) return;
        throw new Error([...shaders.map((shader) => gl.getShaderInfoLog(shader)), gl.getProgramInfoLog(id)].filter(Boolean).join('\n') || 'Programa');
      },
      at: (name) => {
        if (!known.has(name)) known.set(name, gl.getUniformLocation(id, name));
        return known.get(name)!;
      },
    };
  }

  #mesh(data: Float32Array): Mesh {
    const gl = this.#gl;
    const vao = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (const [i, size, offset] of [[0, 3, 0], [1, 3, 3], [2, 3, 6], [3, 4, 9]] as const) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, STRIDE * 4, offset * 4);
    }
    return { vao, count: data.length / STRIDE, indexed: false, free: () => { gl.deleteVertexArray(vao); gl.deleteBuffer(buffer); } };
  }

  /** Lee las mallas que deja preparadas tools/prepare.ts. */
  #loadFigures(file: ArrayBuffer): void {
    const gl = this.#gl;
    const data = new DataView(file);
    let at = 0;
    for (const name of 'pnbrqk') {
      const [vertices, indices] = [data.getUint32(at, true), data.getUint32(at + 4, true)];
      at += 8;
      const points = new Float32Array(vertices * STRIDE);
      for (let i = 0; i < vertices; i++, at += 10) {
        for (let k = 0; k < 3; k++) {
          points[i * STRIDE + k] = data.getInt16(at + k * 2, true) / 10_000;
          points[i * STRIDE + 3 + k] = data.getInt8(at + 6 + k) / 127;
        }
        points[i * STRIDE + 6] = data.getInt8(at + 9);
        points[i * STRIDE + 11] = KIND.figure;
      }
      const mesh = this.#mesh(points);
      gl.bindVertexArray(mesh.vao);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      const index = new Uint16Array(file.slice(at, at + indices * 2));
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
      at += indices * 2;
      this.#solids.set(name, { ...mesh, count: indices, indexed: true });
      this.#shapes.set(name, { points, index });
    }
  }

  #texture(width: number, height: number, format: number | null, filter: number): WebGLTexture {
    const gl = this.#gl;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    if (format === gl.RGBA16F) gl.texImage2D(gl.TEXTURE_2D, 0, format, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, key, filter);
    for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
    return texture;
  }

  #target(width: number, height: number): Target {
    const gl = this.#gl;
    const texture = this.#texture(width, height, this.#hdr ? gl.RGBA16F : null, gl.LINEAR);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { fbo, texture, width, height };
  }

  #depthTarget(): Target {
    const gl = this.#gl;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW, SHADOW);
    for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, key, gl.LINEAR);
    for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    return { fbo, texture, width: SHADOW, height: SHADOW };
  }

  #resize(): void {
    const gl = this.#gl;
    const ratio = Math.min(devicePixelRatio, 2);
    const size = (side: number, scale: number): number => Math.max(2, Math.round(side * ratio * scale));
    const { clientWidth, clientHeight } = this.canvas;
    // El lienzo va siempre a tamaño completo. Lo que baja es la escena: el último paso la amplía mejor que el navegador.
    const [full, tall] = [size(clientWidth, 1), size(clientHeight, 1)];
    if (this.canvas.width !== full || this.canvas.height !== tall) {
      this.canvas.width = full;
      this.canvas.height = tall;
    }
    const [width, height] = [size(clientWidth, this.quality), size(clientHeight, this.quality)];
    if (this.#scene?.width === width && this.#scene.height === height) return;
    for (const target of [this.#scene, ...(this.#glow ?? [])]) if (target) {
      gl.deleteFramebuffer(target.fbo);
      gl.deleteTexture(target.texture);
    }
    if (this.#samples) {
      gl.deleteFramebuffer(this.#samples.fbo);
      for (const buffer of this.#samples.buffers) gl.deleteRenderbuffer(buffer);
    }
    this.#scene = this.#target(width, height);
    this.#glow = [this.#target(width >> 2 || 1, height >> 2 || 1), this.#target(width >> 2 || 1, height >> 2 || 1)];
    const format = this.#hdr ? gl.RGBA16F : gl.RGBA8;
    const best = (kind: number): number => Math.min(4, (gl.getInternalformatParameter(gl.RENDERBUFFER, kind, gl.SAMPLES) as Int32Array)[0] ?? 0);
    const count = Math.min(best(format), best(gl.DEPTH_COMPONENT24));
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    const buffers = ([[format, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]] as const).map(([kind, slot]) => {
      const buffer = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, count, kind, width, height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, slot, gl.RENDERBUFFER, buffer);
      return buffer;
    });
    this.#samples = { fbo, buffers };
  }

  // Escenario

  setArena(name: ArenaName, animate: boolean): void {
    const gl = this.#gl;
    if (animate && this.#built) this.#keepPicture();
    this.#arena = ARENAS[name];
    this.#built = raise(name);
    for (const mesh of [this.#scenery, this.#sea, ...this.#movers]) mesh?.free();
    this.#scenery = this.#mesh(this.#built.scenery);
    this.#sea = this.#built.liquid ? this.#mesh(this.#built.liquid) : null;
    this.#movers = this.#built.movers.map(({ mesh }) => this.#mesh(mesh));
    this.#shadowFresh = false;
    this.#motes = this.#arena.motes.flatMap(({ color, count, size, rise, drift, bright }) => Array.from({ length: count }, (): Speck => ({
      x: (Math.random() - 0.5) * 26, y: Math.random() * 6 - 0.5, z: Math.random() * 22 - 14,
      vx: drift * (Math.random() - 0.5) * 0.6, vy: rise * (0.6 + Math.random() * 0.8), vz: drift * (Math.random() - 0.5) * 0.4,
      age: Math.random() * 60, life: Infinity, size: size * (0.6 + Math.random() * 0.8), color, solid: bright ? 0 : 0.9, gravity: 0, drag: 0, grow: drift,
    })));
    gl.bindVertexArray(null);
  }

  /** Guarda la imagen actual para que el escenario nuevo se abra paso desde el centro. */
  #keepPicture(): void {
    const gl = this.#gl;
    const texture = this.#texture(this.canvas.width, this.canvas.height, null, gl.LINEAR);
    this.draw(0, ...this.#drawn, true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    // El lienzo no tiene transparencia: copiarlo a una textura con alfa da error.
    gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGB8, 0, 0, this.canvas.width, this.canvas.height, 0);
    gl.deleteTexture(this.#before);
    this.#before = texture;
    this.#wipe = 0;
  }

  refreshShadows(): void {
    this.#shadowFresh = false;
  }

  /** Puntos de la superficie de una figura, para deshacerla en partículas. */
  surface(kind: string, count: number): { readonly at: Vec; readonly brass: boolean }[] {
    const { points, index } = this.#shapes.get(kind)!;
    const corner = (i: number): Vec => {
      const v = index[i]! * STRIDE;
      return [points[v]!, points[v + 1]!, points[v + 2]!];
    };
    // Los triángulos son desiguales: se eligen según su superficie para que los puntos queden repartidos.
    const areas = new Float32Array(index.length / 3);
    let total = 0;
    for (let i = 0; i < areas.length; i++) {
      const a = corner(i * 3);
      areas[i] = total += Math.hypot(...cross(add(corner(i * 3 + 1), a, -1), add(corner(i * 3 + 2), a, -1)));
    }
    return Array.from({ length: count }, () => {
      const goal = Math.random() * total;
      let [low, high] = [0, areas.length - 1];
      while (low < high) {
        const middle = (low + high) >> 1;
        if (areas[middle]! < goal) low = middle + 1;
        else high = middle;
      }
      const i = low * 3;
      const [u, v] = [Math.random(), Math.random()];
      const [s, t] = u + v > 1 ? [1 - u, 1 - v] : [u, v];
      const a = corner(i);
      return { at: add(add(a, add(corner(i + 1), a, -1), s), add(corner(i + 2), a, -1), t), brass: points[index[i]! * STRIDE + 6]! > 0 };
    });
  }

  // Cámara

  #aim(): void {
    const aspect = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight);
    const [s, c] = [Math.sin(this.pitch), Math.cos(this.pitch)];
    const { far, middle } = this.#reach(this.pitch, aspect);
    const back: Vec = [Math.sin(this.yaw), 0, Math.cos(this.yaw)];
    const forward: Vec = [-c * back[0], -s, -c * back[2]];
    const up: Vec = [-s * back[0], c, -s * back[2]];
    const jolt: Vec = [Math.sin(this.#time * 71) * this.shake, Math.cos(this.#time * 83) * this.shake, 0];
    const target = add([this.lookX, 0, this.lookZ], back, middle * this.zoom);
    this.#forward = forward;
    this.#up = up;
    this.#eye = add(add(target, forward, -far * this.zoom), jolt);
    this.#matrix = multiply(perspective(FOV, aspect, 2, 140), view(this.#eye, forward, up));
  }

  #reach(pitch: number, aspect: number): { readonly far: number; readonly middle: number } {
    const [s, c] = [Math.sin(pitch), Math.cos(pitch)];
    // La distancia justa para que quepa el tablero con sus figuras, sea cual sea la pantalla.
    // Se calcula como si se mirara desde las blancas: vale igual para cualquier giro.
    const [wide, middle] = aspect > 1 ? [5.3, 0.05] : [4.35, -0.4];
    const above = smooth(0.6, 1.4, pitch);
    let far = 5;
    for (const x of [-wide, wide]) for (const z of aspect > 1 ? [lerp(-6.4, -5, above), lerp(5.6, 5.2, above)] : [-5.2, 5.5]) for (const y of [0, z < 0 ? lerp(1.4, 0, smooth(1.4, 1.55, pitch)) : 0]) {
      const depth = -s * y - c * (z - middle);
      far = Math.max(far, Math.abs(x) / (FOV * aspect * 0.985) - depth, Math.abs(c * y - s * (z - middle)) / (FOV * 0.97) - depth);
    }
    return { far, middle };
  }

  /** Cuánto hay que acercarse para que a lo ancho y a lo alto quepan esas medidas, en casillas. */
  zoomFor(pitch: number, width: number, height: number): number {
    const aspect = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight);
    return Math.max(width / aspect, height) / (2 * FOV) / this.#reach(pitch, aspect).far;
  }

  /** Dónde cae en la pantalla un punto del escenario. */
  project([x, y, z]: Vec): readonly [x: number, y: number] {
    const m = this.#matrix;
    const at = (row: number): number => m[row]! * x + m[row + 4]! * y + m[row + 8]! * z + m[row + 12]!;
    const w = at(3);
    return [(at(0) / w + 1) / 2 * this.canvas.clientWidth, (1 - at(1) / w) / 2 * this.canvas.clientHeight];
  }

  /** Rayo que sale de la cámara y pasa por un punto de la pantalla. */
  ray(clientX: number, clientY: number): { readonly from: Vec; readonly to: Vec } {
    const box = this.canvas.getBoundingClientRect();
    const x = ((clientX - box.left) / box.width) * 2 - 1;
    const y = 1 - ((clientY - box.top) / box.height) * 2;
    const right = cross(this.#forward, this.#up);
    const up = this.#up;
    return { from: this.#eye, to: add(add(this.#forward, right, x * FOV * (box.width / box.height)), up, y * FOV) };
  }

  /** Con la cámara alta se recuestan un poco hacia el fondo, para enseñar el perfil sin salirse de su casilla. */
  #stand(place: Pose): Mat {
    const lean = 0.38 * smooth(0.6, 1, this.pitch);
    if (lean === 0) return pose(place);
    const slide = 0.4 * Math.sin(lean);
    const base = pose({
      x: (place.x ?? 0) + slide * Math.sin(this.yaw), y: (place.y ?? 0) + 0.3 * lean * Math.sin(lean), z: (place.z ?? 0) + slide * Math.cos(this.yaw),
      ry: this.yaw, rx: -lean, s: lerp(1, 0.75, lean),
    });
    return multiply(base, multiply(pose({ ry: -this.yaw }), pose({ ...place, x: 0, y: 0, z: 0 })));
  }

  // Fotograma

  draw(step: number, solids: readonly Solid[], chunks: readonly Solid[], still = false): void {
    if (!this.#scenery || !this.#built) return;
    const gl = this.#gl;
    this.#drawn = [solids, chunks];
    this.#time += step;
    this.shake *= Math.exp(-step * 9);
    if (this.#wipe < 1) this.#wipe = Math.min(1, this.#wipe + step / 1.15);
    else if (this.#before) {
      gl.deleteTexture(this.#before);
      this.#before = null;
    }
    this.#resize();
    this.#aim();
    const light = this.hour === 'propia' ? this.#arena.light : HOURS[this.hour].light;
    const fixed = pose({});
    const movers = this.#built.movers.map(({ motion }, i): Placed => ({ mesh: this.#movers[i]!, model: pose(motion(this.#time)) }));
    // Desde arriba las figuras son planas, como en un diagrama: se cambian unas por otras mientras sube la cámara.
    const flatness = smooth(1.3, 1.5, this.pitch);
    const standing = flatness < 0.5 ? solids : [];
    const figures = standing.map(({ kind, place }): Placed => ({ mesh: this.#solids.get(kind)!, model: this.#stand(place) }));
    const bits = chunks.map(({ place }): Placed => ({ mesh: this.#chunk, model: pose(place) }));
    const drawPlaced = (program: Program, { mesh, model }: Placed): void => {
      gl.uniformMatrix4fv(program.at('uModel'), false, model);
      this.#paint(mesh);
    };
    const drawSolids = (): void => {
      const { at } = this.#world;
      const set = FIGURES[this.figures];
      gl.uniform3fv(at('uMetal'), set.metal);
      for (const [list, placed] of [[standing, figures], [chunks, bits]] as const) list.forEach(({ color, hint, flash }, i) => {
        const look = set[color];
        gl.uniform3fv(at('uFig'), look.color);
        gl.uniform3fv(at('uFigGrain'), look.grain);
        gl.uniform3fv(at('uFigGlow'), look.glow);
        gl.uniform2f(at('uFigKind'), look.kind, look.gloss);
        gl.uniform3fv(at('uHint'), hint ?? [0, 0, 0]);
        gl.uniform1f(at('uFlash'), flash ?? 0);
        drawPlaced(this.#world, placed[i]!);
      });
      gl.uniform1f(at('uFlash'), 0);
    };

    /** Un casco algo más grande del que solo se ve la cara de atrás: asoma como un contorno. */
    const drawInk = (): void => {
      const { at } = this.#world;
      const pixel = (2 * FOV * Math.hypot(...this.#eye)) / Math.max(1, this.canvas.clientHeight);
      gl.uniform1f(at('uGrow'), clamp(pixel * 1.5, 0.008, 0.032));
      gl.cullFace(gl.FRONT);
      // Un poco hacia el fondo, para que no asome a puntos por los pliegues de la propia figura.
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(0, 1.1e6 / dot(this.#eye, this.#eye));
      standing.forEach(({ color, hint }, i) => {
        gl.uniform4f(at('uInk'), ...(hint ?? INK[color]), 1);
        drawPlaced(this.#world, figures[i]!);
      });
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.cullFace(gl.BACK);
      gl.uniform1f(at('uGrow'), 0);
      gl.uniform4f(at('uInk'), 0, 0, 0, 0);
    };

    // Sombras: las del escenario se guardan. Las de lo que se mueve se repiten solo si algo ha cambiado de sitio.
    const moving = [...movers, ...figures, ...bits];
    const settled = this.#shadowFresh && moving.length === this.#shadowed.length
      && moving.every(({ mesh, model }, i) => mesh === this.#shadowed[i]!.mesh && model.every((value, k) => value === this.#shadowed[i]!.model[k]));
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(this.#shadowing.id);
    gl.viewport(0, 0, SHADOW, SHADOW);
    gl.uniform1f(this.#shadowing.at('uWind'), 0);
    if (!this.#shadowFresh) {
      const down: Vec = [-light.from[0], -light.from[1], -light.from[2]];
      this.#sunView = multiply(ortho(15, 14, 1, 70), view(add([0, 0, -2.6], light.from, 34), down, [0, 0, -1]));
      gl.uniformMatrix4fv(this.#shadowing.at('uView'), false, this.#sunView);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.#shadowBase.fbo);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      for (const mesh of [this.#scenery, this.#board]) drawPlaced(this.#shadowing, { mesh, model: fixed });
      this.#shadowFresh = true;
    }
    if (!settled) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.#shadowBase.fbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.#shadowLive.fbo);
      gl.blitFramebuffer(0, 0, SHADOW, SHADOW, 0, 0, SHADOW, SHADOW, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.#shadowLive.fbo);
      for (const one of moving) drawPlaced(this.#shadowing, one);
      this.#shadowed = moving;
    }

    // Escena
    const { width, height } = this.#scene!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.#samples!.fbo);
    gl.viewport(0, 0, width, height);
    gl.clearColor(...light.fog, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.#world.id);
    this.#illuminate(this.#world);
    const tiles = TILES[this.tiles];
    gl.uniform1i(this.#world.at('uTile'), tiles.pattern);
    gl.uniform3fv(this.#world.at('uTileA'), tiles.a);
    gl.uniform3fv(this.#world.at('uTileB'), tiles.b);
    gl.uniform3fv(this.#world.at('uTileC'), tiles.c);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.#marksTexture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 8, 8, gl.RGBA, gl.UNSIGNED_BYTE, this.marks);
    gl.uniform1i(this.#world.at('uMarks'), 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.#glyphs);
    gl.uniform1i(this.#world.at('uGlyphs'), 2);
    gl.uniform1f(this.#world.at('uTurned'), Math.cos(this.yaw) < 0 ? 1 : 0);
    gl.uniform3f(this.#world.at('uHint'), 0, 0, 0);
    gl.uniform1f(this.#world.at('uFlash'), 0);
    // De delante hacia atrás: lo que queda tapado se descarta antes de calcular su luz, que es lo caro.
    gl.enable(gl.CULL_FACE);
    drawSolids();
    drawInk();
    for (const one of movers) drawPlaced(this.#world, one);
    for (const mesh of [this.#board, this.#scenery]) drawPlaced(this.#world, { mesh, model: fixed });
    gl.disable(gl.CULL_FACE);

    if (this.#sea && this.#arena.liquid) {
      const { kind, shallow, deep, foam } = this.#arena.liquid;
      gl.useProgram(this.#liquid.id);
      this.#illuminate(this.#liquid);
      gl.uniformMatrix4fv(this.#liquid.at('uModel'), false, pose({}));
      gl.uniform1i(this.#liquid.at('uLiquid'), kind);
      gl.uniform3fv(this.#liquid.at('uShallow'), shallow);
      gl.uniform3fv(this.#liquid.at('uDeep'), deep);
      gl.uniform3fv(this.#liquid.at('uFoam'), foam);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      this.#paint(this.#sea);
    }
    this.#drawSpecks(still ? 0 : step);

    // Resplandor y ajuste final
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.#samples!.fbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.#scene!.fbo);
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindVertexArray(this.#empty);
    gl.useProgram(this.#blur.id);
    const [a, b] = this.#glow!;
    gl.viewport(0, 0, a.width, a.height);
    for (const [from, to, x, y, cut] of [
      [this.#scene!, a, 1, 0, this.#hdr ? 1.45 : 0.85], [a, b, 0, 1, 0], [b, a, 2.4, 0, 0], [a, b, 0, 2.4, 0],
    ] as const) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo);
      this.#bind(this.#blur, 'uImage', 0, from.texture);
      gl.uniform2f(this.#blur.at('uStep'), x / a.width, y / a.height);
      gl.uniform1f(this.#blur.at('uCut'), cut);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.#final.id);
    this.#bind(this.#final, 'uImage', 0, this.#scene!.texture);
    this.#bind(this.#final, 'uBloom', 1, b.texture);
    this.#bind(this.#final, 'uBefore', 2, this.#before ?? this.#glyphs);
    gl.uniform1f(this.#final.at('uExposure'), light.exposure);
    gl.uniform1f(this.#final.at('uWipe'), this.#wipe);
    gl.uniform1f(this.#final.at('uAspect'), width / height);
    gl.uniform1f(this.#final.at('uTime'), this.#time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (flatness > 0) this.#drawFlats(solids, flatness);
  }

  #drawFlats(solids: readonly Solid[], alpha: number): void {
    const gl = this.#gl;
    const { id, at } = this.#flat;
    gl.useProgram(id);
    this.#bind(this.#flat, 'uImage', 0, this.#flats);
    gl.uniformMatrix4fv(at('uView'), false, this.#matrix);
    gl.uniform1f(at('uAlpha'), alpha);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // Las que van por el aire se pintan las últimas, por encima de las demás.
    for (const { kind, color, place, flash } of [...solids].sort((a, b) => (a.place.y ?? 0) - (b.place.y ?? 0))) {
      gl.uniform4f(at('uAt'), place.x ?? 0, clamp(place.y ?? 0, 0, 2), place.z ?? 0, 0.94 * (place.s ?? 1));
      gl.uniform4f(at('uCell'), FLAT_KINDS.indexOf(kind), color === 'w' ? 0 : 1, 1 / FLAT_KINDS.length, 1 / 2);
      gl.uniform2f(at('uTurn'), this.yaw, -(place.rz ?? 0));
      gl.uniform1f(at('uFlash'), flash ?? 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.disable(gl.BLEND);
  }

  #bind(program: Program, name: string, slot: number, texture: WebGLTexture): void {
    const gl = this.#gl;
    gl.activeTexture(gl.TEXTURE0 + slot);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(program.at(name), slot);
  }

  #paint(mesh: Mesh): void {
    const gl = this.#gl;
    gl.bindVertexArray(mesh.vao);
    if (mesh.indexed) gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
    else gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  #illuminate(program: Program): void {
    const gl = this.#gl;
    const light = this.hour === 'propia' ? this.#arena.light : HOURS[this.hour].light;
    gl.uniformMatrix4fv(program.at('uView'), false, this.#matrix);
    gl.uniformMatrix4fv(program.at('uSunView'), false, this.#sunView);
    gl.uniform3fv(program.at('uSunDir'), light.from);
    gl.uniform3fv(program.at('uSun'), light.sun);
    gl.uniform3fv(program.at('uSky'), light.sky);
    gl.uniform3fv(program.at('uGround'), light.ground);
    gl.uniform3fv(program.at('uFogColor'), light.fog);
    gl.uniform3fv(program.at('uEye'), this.#eye);
    gl.uniform2fv(program.at('uFog'), this.#arena.fog ?? [12, 20]);
    gl.uniform1f(program.at('uTime'), this.#time);
    gl.uniform1f(program.at('uWind'), this.#time);
    gl.uniform1f(program.at('uCaustic'), this.#arena.caustic ?? 0);
    this.#bind(program, 'uShadow', 0, this.#shadowLive.texture);
    // Primero las antorchas del estrado, que son las que iluminan el tablero.
    const lamps = [...this.#built!.flames].sort((p, q) => Math.hypot(p.at[0], p.at[2]) - Math.hypot(q.at[0], q.at[2])).slice(0, 8);
    gl.uniform1i(program.at('uLamps'), lamps.length);
    if (lamps.length === 0) return;
    gl.uniform3fv(program.at('uLampAt'), lamps.flatMap(({ at }) => [at[0], at[1] + 0.35, at[2]]));
    gl.uniform3fv(program.at('uLampColor'), lamps.flatMap(({ color, size }, i) => {
      const flicker = size > 0 ? 0.85 + 0.12 * Math.sin(this.#time * 9 + i * 2.3) + 0.08 * Math.sin(this.#time * 23 + i) : 1;
      return color.map((c) => c * flicker * (size > 0 ? 2.6 : 1.9));
    }));
  }

  // Partículas

  spawn(speck: Partial<Speck> & Pick<Speck, 'x' | 'y' | 'z' | 'life' | 'size' | 'color'>): void {
    if (this.specks.length < 2600) this.specks.push({ vx: 0, vy: 0, vz: 0, age: 0, solid: 0, gravity: 0, drag: 0, grow: 0, ...speck });
  }

  #drawSpecks(step: number): void {
    const gl = this.#gl;
    if (step > 0) for (const { at, color, size, smoke } of this.#built!.flames) {
      if (size === 0) continue;
      if (Math.random() < step * 34) this.spawn({
        x: at[0] + (Math.random() - 0.5) * size * 0.32, y: at[1], z: at[2] + (Math.random() - 0.5) * size * 0.32,
        vy: size * (1.1 + Math.random()), life: 0.45 + Math.random() * 0.4, size: size * 0.62, color: [color[0] * 1.1, color[1] * 0.95, color[2] * 0.8], grow: -0.7,
      });
      if (Math.random() < step * 5) this.spawn({
        x: at[0], y: at[1] + size * 0.3, z: at[2], vx: Math.random() - 0.5, vy: size * 1.6 + Math.random(), vz: Math.random() - 0.5,
        life: 0.9, size: 0.06, color: [color[0] * 2, color[1] * 2, color[2] * 2], drag: 0.8,
      });
      if (smoke && Math.random() < step * 5) this.spawn({
        x: at[0], y: at[1] + 0.6, z: at[2], vx: 0.5, vy: 1.3, life: 2.6, size: 1.3, color: [0.09, 0.05, 0.06], solid: 0.4, grow: 1.1,
      });
    }
    const data: number[] = [];
    const push = (s: Speck, alpha: number, size: number): void => {
      data.push(s.x, s.y, s.z, size, s.color[0] * alpha, s.color[1] * alpha, s.color[2] * alpha, s.solid * alpha);
    };
    this.#arena.motes.reduce((start, { count, blink }) => {
      for (const s of this.#motes.slice(start, start + count)) {
        s.age += step;
        s.x += (s.vx + Math.sin(s.age * 0.7 + s.z) * s.grow * 0.25) * step;
        s.z += (s.vz + Math.cos(s.age * 0.6 + s.x) * s.grow * 0.2) * step;
        s.y += s.vy * step;
        if (s.y > 6) s.y = -0.6;
        if (s.y < -0.7) s.y = 6;
        if (Math.abs(s.x) > 13) s.x *= -0.98;
        if (s.z > 9) s.z = -13.5;
        if (s.z < -14) s.z = 8.5;
        push(s, (blink ? Math.max(0, Math.sin(s.age * 1.7 + s.x)) : 0.85) * smooth(-0.7, 0, s.y) * smooth(6, 5, s.y), s.size);
      }
      return start + count;
    }, 0);
    for (let i = this.specks.length - 1; i >= 0; i--) {
      const s = this.specks[i]!;
      s.age += step;
      if (s.age >= s.life) {
        this.specks[i] = this.specks.at(-1)!;
        this.specks.pop();
        continue;
      }
      if (s.age < 0) {
        if (s.solid > 0) push(s, 1, s.size);
        continue;
      }
      const slow = Math.exp(-s.drag * step);
      s.vy = (s.vy - s.gravity * step) * slow;
      s.vx *= slow;
      s.vz *= slow;
      s.x += s.vx * step;
      s.y += s.vy * step;
      s.z += s.vz * step;
      const t = s.age / s.life;
      push(s, Math.min(1, t * 9 + (s.solid > 0.8 ? 1 : 0)) * (1 - t * t), s.size * Math.max(0.05, 1 + s.grow * t));
    }
    if (data.length === 0) return;
    gl.useProgram(this.#particles.id);
    gl.uniformMatrix4fv(this.#particles.at('uView'), false, this.#matrix);
    gl.uniform1f(this.#particles.at('uPixels'), clamp(this.#scene!.height / (2 * FOV), 1, 1e5));
    gl.bindVertexArray(this.#cloud.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#cloud.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STREAM_DRAW);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawArrays(gl.POINTS, 0, data.length / 8);
    gl.depthMask(true);
  }
}
