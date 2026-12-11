import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  fit,
  layoutById,
  relativeIn,
  type Dim,
  type Layout,
  type ParamDef,
  type Params,
} from './layouts';
import { chain, ink, neighbours, sequence } from './links';
import { listPrimes, sieve } from './primes';
import { Cloud, type View } from './render/cloud';
import { Frame } from './render/frame';
import { Turner, type Plane } from './render/nd';
import { RowLines } from './render/rowLines';
import { findRows, ranksOf, type Row } from './rows';
import { describeNumber, describeRow, formatNumber } from './ui/describe';
import { Panel, ROW_STOPS, type Join } from './ui/panel';
import { Readout } from './ui/readout';

// Colours here are picked by eye for the screen and passed to the shaders as they are.
THREE.ColorManagement.enabled = false;

const COUNTS = [1_000, 3_000, 10_000, 30_000, 100_000, 300_000, 1_000_000] as const;
const MORPH_SECONDS = 2.4;
const FLY_SECONDS = 1.6;
const FIELD_OF_VIEW = 38;
/** How strongly the non-primes show, by dimension. Deeper clouds overlap more, so they get less. */
const OTHERS: Record<Dim, number> = { 2: 0.2, 3: 0.1, 4: 0.055, 5: 0.045 };
/**
 * On a walk the non-primes sit along the steps, so the longer the walk, the
 * more of them crowd into each pixel of path, until they wash it out and slow
 * the drawing. Past this many numbers they fade fast: to a ninth at three times as many, gone at ten.
 */
const PATH_OTHERS = 100_000;
const CALM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const GROUND = new THREE.Color('#091430');
const PALETTE = {
  prime: '#fff1d6',
  near: '#ffa64d',
  far: '#7db4ff',
  other: '#6f8fe0',
  frame: '#33509a',
};

const smooth = (t: number) => t * t * (3 - 2 * t);

// ---- Scene ----

const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const panelRoot = document.querySelector<HTMLElement>('#panel')!;
const meter = document.querySelector<HTMLElement>('#meter')!;

function startRenderer(): THREE.WebGLRenderer {
  try {
    return new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (error) {
    panelRoot.textContent =
      'This piece draws with WebGL, which this browser has switched off or does not support. Try another browser, or turn on hardware acceleration in its settings.';
    throw error;
  }
}

const renderer = startRenderer();
renderer.setClearColor(GROUND);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.005, 200);

const turner = new Turner();
const cloud = new Cloud(turner.matrix);
cloud.uniforms.uPrime.value.set(PALETTE.prime);
cloud.uniforms.uNear.value.set(PALETTE.near);
cloud.uniforms.uFar.value.set(PALETTE.far);
cloud.uniforms.uOther.value.set(PALETTE.other);
const frame = new Frame(turner.matrix, new THREE.Color(PALETTE.frame), GROUND);
const rowLines = new RowLines(cloud.uniforms);
scene.add(frame.lines, cloud.lines, rowLines.mesh, cloud.points);

const readout = new Readout(
  document.querySelector<HTMLElement>('#readout')!,
  document.querySelector<HTMLElement>('#ring')!,
);

// ---- What is on show ----

let layout: Layout = layoutById('rows')!;
let count: number = 100_000;
let params: Params = {};
let paramDefs: ParamDef[] = [];
let dots = true;
let others = true;
let lines = false;
/** The lines were switched on for a walk, whose path is its picture, and go off again on leaving it. */
let linesLent = false;
/** What the lines show: the richest rows, primes side by side, each prime to the next, or every number in order. */
let join: Join = 'rows';
/** How many of the richest rows are picked out. */
const ROWS_AT_FIRST = 30;
let rowsShown = ROWS_AT_FIRST;
let drift = !CALM;

let primes: Uint32Array = new Uint32Array(0);
let flags: Uint8Array = new Uint8Array(0);
let scratch = new Float32Array(0);
let sizeFrom = 0;
let sizeTo = 0;
let sizeNow = 0;
let othersNow = 0;
let dotsNow = 1;
/** Factor the arrangement on show was scaled by to fit the view. */
let fitScale = 1;

// ---- Lines ----

interface Links {
  pairs: Uint32Array;
  join: Join;
  /**
   * For the richest rows: the rows, best first; the highest power their
   * formulas can have; and whether they bend with the arrangement.
   */
  rows?: { list: Row[]; degree: number; bent: boolean };
}
const NO_PAIRS = new Uint32Array(0);
/** The most rows ever found: the top of the "Rows shown" slider. */
const MOST_ROWS = ROW_STOPS[ROW_STOPS.length - 1];
/** Width of a row's line, in CSS pixels. */
const ROW_WIDTH = 3;
/** The lines on screen, or null when none are loaded. */
let linked: Links | null = null;
/** Lines that take over once the ones on screen have faded out. */
let linksWaiting: Links | null = null;
/**
 * When to work out the side-by-side lines afresh, on the clock `tick` keeps; 0 for never.
 * Finding them takes too long to do on every step of a slider with many numbers
 * in 4D or 5D, so there the lines step out while it moves and return when it rests.
 */
let relinkDue = 0;
const RELINK_AFTER = 0.18;
/** Above this many prime-and-cell checks, the search waits for the slider to rest. */
const QUICK_SEARCH = 1_500_000;
/** How bright the lines should be, and are. The more line there is to draw, the fainter. */
let lineAlpha = 0;
let lineAlphaNow = 0;
/** 0 while the lines are faded out, 1 when fully shown. */
let linesNow = 0;
/**
 * With lines on, a dot is drawn no wider than this, in the arrangement's own
 * units where neighbours are 1 apart, so the lines between dots can be seen.
 */
const DOT_WITH_LINES = 0.55;
/** The share of its usual size a dot shrinks to while lines show, and the share it is at now. */
let dotShrink = 1;
let dotScale = 1;

/** Brightest a line may be, and how much line (in cloud radii) can be drawn before it dims. */
const LINE_LOOK: Record<Join, { most: number; budget: number }> = {
  rows: { most: 0.8, budget: 60 },
  all: { most: 0.4, budget: 90 },
  next: { most: 0.6, budget: 120 },
  near: { most: 0.85, budget: 160 },
};

const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x));

/**
 * Not every arrangement has straight rows, and side by side means nothing in
 * the sieve box. There the lines fall back to the next kind down.
 */
function joinNow(): Join {
  let kind = join;
  if (kind === 'rows' && !layout.lattice) kind = 'near';
  if (kind === 'near' && layout.reach === null) kind = 'next';
  return kind;
}

function buildLinks(): Links {
  const kind = joinNow();
  if (kind === 'rows') {
    const lattice = layout.lattice!(count, params);
    return {
      join: kind,
      pairs: NO_PAIRS,
      rows: {
        list: findRows(lattice, flags, MOST_ROWS),
        degree: lattice.kind === 'cells' ? lattice.degree : 1,
        bent: lattice.kind === 'steps',
      },
    };
  }
  const limit = cloud.linkLimit;
  if (kind === 'near') {
    return { join: kind, pairs: neighbours(scratch, primes, layout.dim, layout.reach! * fitScale, limit) };
  }
  return { join: kind, pairs: kind === 'all' ? sequence(count, limit) : chain(primes, limit) };
}

/** Thin lines on a sharp screen cover less of it, so they can be brighter. */
function alphaFor(links: Links): number {
  const { most, budget } = LINE_LOOK[links.join];
  // Rows are drawn a few pixels wide whatever the screen; `show` says how much line the chosen rows add up to.
  if (links.rows) return clamp(budget / (rowLines.show(rowsShown) + 1e-6), 0.08, most);
  const sharpness = Math.min(window.devicePixelRatio, 2);
  return clamp((budget * sharpness) / (ink(scratch, links.pairs) + 1e-6), 0.006, most);
}

function showLinks(links: Links): void {
  if (links.rows) {
    cloud.setLinks(null);
    rowLines.set(links.rows.list, scratch, links.rows.bent);
    cloud.setRanks(ranksOf(links.rows.list, count));
  } else {
    if (linked?.rows) {
      rowLines.set([], scratch, false);
      cloud.setRanks(null);
    }
    cloud.setLinks(links.pairs, links.join === 'all');
  }
  const hadRows = linked?.rows?.list.length ?? -1;
  linked = links;
  lineAlpha = lineAlphaNow = alphaFor(links);
  linksWaiting = null;
  drop();
  // The slider's label says how many rows there are when there are fewer than it asks for.
  if ((links.rows?.list.length ?? -1) !== hadRows) refresh();
}

/** How many directions a grid of this many dimensions has rows in. */
const rowDirections = (dim: number) => (3 ** dim - 1) / 2;

/**
 * Bring the lines up to date: at once, after fading out the ones on screen,
 * or (`rest`) once a slider that is being dragged has come to rest.
 */
function relink(how: 'now' | 'swap' | 'rest'): void {
  relinkDue = 0;
  if (!lines) return;
  const kind = joinNow();
  if (how === 'rest') {
    const slow =
      (kind === 'near' && primes.length * 3 ** layout.dim > QUICK_SEARCH) ||
      (kind === 'rows' && count * rowDirections(layout.dim) > QUICK_SEARCH);
    if (slow && linked) {
      relinkDue = now + RELINK_AFTER;
      return;
    }
    how = 'now';
  }
  if (linked && linked.join === kind && (kind === 'next' || kind === 'all')) {
    // The same numbers stay joined in every arrangement; only the brightness needs a new look.
    linksWaiting = null;
    lineAlpha = alphaFor(linked);
    if (how === 'now') lineAlphaNow = lineAlpha;
    return;
  }
  const links = buildLinks();
  if (how === 'now' || linked === null) showLinks(links);
  else linksWaiting = links;
}

/**
 * Give the arrangement its sliders, keeping any value the last arrangement
 * shared with it. With `settled`, only the sliders whose setting does not
 * depend on how many numbers there are keep theirs.
 */
function adopt(next: Layout, keep: Params, settled = false): void {
  paramDefs = next.params(count);
  const fresh: Params = {};
  for (const def of paramDefs) {
    const kept = settled && !def.sticky ? undefined : keep[def.key];
    fresh[def.key] =
      kept !== undefined && kept >= def.min && kept <= def.max ? Math.round(kept) : def.value;
  }
  params = fresh;
}

/** Work out where every number goes and send the dots there. */
function place(mode: 'morph' | 'snap'): void {
  if (scratch.length !== count * 5) scratch = new Float32Array(count * 5);
  else scratch.fill(0);
  layout.fill(scratch, count, params);
  const fitted = fit(scratch, count);

  fitScale = fitted.scale;

  if (cloud.count !== count) {
    flags = sieve(count);
    primes = listPrimes(flags);
    cloud.reset(flags, scratch);
    linked = null;
    linksWaiting = null;
    mode = 'snap';
  } else if (mode === 'morph' && !CALM) {
    cloud.morphTo(scratch);
  } else {
    cloud.snapTo(scratch);
  }

  const dot = layout.dot(count, params);
  sizeTo = fitted.scale * dot;
  dotShrink = clamp(DOT_WITH_LINES / dot, 0.45, 1);
  sizeFrom = mode === 'snap' ? sizeTo : sizeNow;

  if (layout.frame) {
    // Half a cell of margin, so the outline clears the outermost dots.
    const half = Array.from(fitted.half, (h) => (h > 0 ? h + 0.5 * fitted.scale : 0));
    frame.setTarget(half);
  } else {
    frame.setTarget(null);
  }

  // Lines along the number line join the same numbers in every arrangement and
  // ride along with the dots. Side-by-side lines belong to one arrangement and are redrawn.
  relink(mode === 'snap' ? 'rest' : CALM ? 'now' : 'swap');
  drop();
}

// ---- Camera ----

const controls = (() => {
  // Registered before the orbit controls so a Shift- or Option-drag reaches us first.
  let turning: { planes: [Plane, Plane]; x: number; y: number; id: number } | null = null;
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      const planes: [Plane, Plane] | null =
        e.altKey && layout.dim >= 5
          ? ['xv', 'yv']
          : e.shiftKey && layout.dim >= 4
            ? ['xw', 'yw']
            : null;
      if (!planes) return;
      turning = { planes, x: e.clientX, y: e.clientY, id: e.pointerId };
      orbit.enabled = false;
      canvas.setPointerCapture(e.pointerId);
    },
    { capture: true },
  );
  canvas.addEventListener('pointermove', (e) => {
    if (!turning || e.pointerId !== turning.id) return;
    turner.nudge(turning.planes[0], (e.clientX - turning.x) * 0.006);
    turner.nudge(turning.planes[1], (e.clientY - turning.y) * 0.006);
    turning.x = e.clientX;
    turning.y = e.clientY;
  });
  const release = (e: PointerEvent) => {
    if (!turning || e.pointerId !== turning.id) return;
    turning = null;
    orbit.enabled = true;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  const orbit = new OrbitControls(camera, canvas);
  orbit.enableDamping = true;
  orbit.dampingFactor = 0.08;
  orbit.zoomToCursor = true;
  orbit.rotateSpeed = 0.7;
  orbit.minDistance = 0.02;
  orbit.maxDistance = 40;
  orbit.autoRotateSpeed = 0.5;
  return { orbit, isTurning: () => turning !== null };
})();
const { orbit } = controls;

let fly: {
  fromArm: THREE.Vector3;
  toArm: THREE.Vector3;
  fromTarget: THREE.Vector3;
  t: number;
} | null = null;
orbit.addEventListener('start', () => (fly = null));

/** Room the controls leave free, used to centre and size the cloud. */
const stage = { width: 1, height: 1, shiftX: 0, shiftY: 0 };

/**
 * How far a cloud can reach from the middle of the view. Every cloud fits a
 * ball of radius 1, but a 4D or 5D shadow swells as parts of it turn toward the eye.
 */
const REACH: Record<Dim, number> = { 2: 1.12, 3: 1.12, 4: 1.5, 5: 1.7 };

function homeDistance(dim: Dim): number {
  const reach = REACH[dim] / Math.tan(THREE.MathUtils.degToRad(FIELD_OF_VIEW / 2));
  const full = window.innerHeight;
  return Math.max((reach * full) / stage.height, (reach * full) / stage.width);
}

/** Flat arrangements are seen head-on; the rest from a little above and to the side. */
function homeArm(dim: Dim): THREE.Vector3 {
  const arm = dim === 2 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0.6, 0.38, 1).normalize();
  return arm.multiplyScalar(homeDistance(dim));
}

function goHome(dim: Dim, instantly = false): void {
  const toArm = homeArm(dim);
  if (instantly || CALM) {
    fly = null;
    orbit.target.set(0, 0, 0);
    camera.position.copy(toArm);
    return;
  }
  fly = {
    fromArm: camera.position.clone().sub(orbit.target),
    toArm,
    fromTarget: orbit.target.clone(),
    t: 0,
  };
}

function setHandling(dim: Dim): void {
  const flatView = dim === 2;
  orbit.enableRotate = !flatView;
  orbit.mouseButtons = {
    LEFT: flatView ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE,
    MIDDLE: THREE.MOUSE.DOLLY,
    RIGHT: THREE.MOUSE.PAN,
  };
  orbit.touches = {
    ONE: flatView ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE,
    TWO: THREE.TOUCH.DOLLY_PAN,
  };
}

function resize(): void {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const ratio = Math.min(window.devicePixelRatio, 2);
  renderer.setPixelRatio(ratio);
  renderer.setSize(width, height, false);

  // Centre the cloud in the room the controls leave free: to their right on a
  // wide window, above them on a narrow one.
  const panel = panelRoot.getBoundingClientRect();
  const beside = panel.height >= height - 1;
  const taken = beside ? panel.width * 0.8 : panel.height * 0.85;
  stage.width = beside ? width - taken : width;
  stage.height = beside ? height : height - taken;
  stage.shiftX = beside ? taken / 2 : 0;
  stage.shiftY = beside ? 0 : taken / 2;

  camera.aspect = width / height;
  camera.setViewOffset(width, height, -stage.shiftX, stage.shiftY, width, height);
  camera.updateProjectionMatrix();

  const pixelsPerUnit =
    (height * ratio) / 2 / Math.tan(THREE.MathUtils.degToRad(FIELD_OF_VIEW / 2));
  cloud.uniforms.uPxScale.value = pixelsPerUnit;
  cloud.uniforms.uMinPx.value = 1.25 * ratio;
  rowLines.resize(width * ratio, height * ratio, ROW_WIDTH * ratio);
}

// ---- The number under the pointer ----

const pointer = { x: 0, y: 0, inside: false, down: false, touch: false, fresh: false };
let downAt = { x: 0, y: 0 };
let hovered = -1;
/** The row under the pointer, counted from the richest; -1 for none. */
let hoveredRow = -1;
let lastPick = 0;

function drop(): void {
  hovered = -1;
  hoveredRow = -1;
  rowLines.hot = -1;
  readout.hide();
}

canvas.addEventListener('pointermove', (e) => {
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  pointer.inside = true;
  pointer.touch = e.pointerType === 'touch';
  if (!pointer.touch) pointer.fresh = true;
});
canvas.addEventListener('pointerleave', () => {
  pointer.inside = false;
  if (!pointer.touch) drop();
});
canvas.addEventListener('pointerdown', (e) => {
  pointer.down = true;
  pointer.touch = e.pointerType === 'touch';
  downAt = { x: e.clientX, y: e.clientY };
  drop();
});
window.addEventListener('pointerup', (e) => {
  if (!pointer.down) return;
  pointer.down = false;
  // A tap, as opposed to a drag, picks the number under the finger.
  if (e.pointerType === 'touch' && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 8) {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.fresh = true;
  }
});
canvas.addEventListener('dblclick', () => goHome(layout.dim));

// ---- Controls ----

const panel = new Panel(panelRoot, {
  dim(dim) {
    if (dim !== layout.dim) choose(relativeIn(layout, dim));
  },
  layout(id) {
    const next = layoutById(id);
    if (next && next !== layout) choose(next);
  },
  count(next) {
    if (next === count) return;
    count = next;
    adopt(layout, params, true);
    place('snap');
    refresh();
  },
  param(key, value) {
    params[key] = value;
    place('snap');
    refresh();
  },
  dots(on) {
    dots = on;
    drop();
    refresh();
  },
  others(on) {
    others = on;
    drop();
    refresh();
  },
  lines(on) {
    lines = on;
    linesLent = false;
    if (on) relink('now');
    drop();
    refresh();
  },
  join(kind) {
    join = kind;
    relink('swap');
    refresh();
  },
  rows(shown) {
    rowsShown = shown;
    if (linked?.rows) lineAlpha = alphaFor(linked);
    drop();
    refresh();
  },
  drift(on) {
    drift = on;
  },
});

function choose(next: Layout): void {
  const was = layout;
  layout = next;
  adopt(next, params);
  // A walk's path is its picture, so its line comes on with it, and goes off
  // again afterwards unless the viewer has touched the switch meanwhile.
  if (next.path && !lines) {
    lines = linesLent = true;
  } else if (!next.path && linesLent) {
    lines = linesLent = false;
  }
  place('morph');
  setHandling(next.dim);
  if (was.dim !== next.dim) goHome(next.dim);
  refresh();
}

function refresh(): void {
  panel.render({
    layout,
    count,
    counts: COUNTS,
    params,
    paramDefs,
    dots,
    others,
    lines,
    join: joinNow(),
    rows: rowsShown,
    rowsFound: linked?.rows ? linked.rows.list.length : MOST_ROWS,
    drift,
  });
  const query = new URLSearchParams({ n: String(count) });
  for (const def of paramDefs) query.set(def.key, String(params[def.key]));
  if (!dots) query.set('dots', 'off');
  if (lines) query.set('lines', join);
  else if (layout.path) query.set('lines', 'off');
  if (lines && join === 'rows' && rowsShown !== ROWS_AT_FIRST) query.set('rows', String(rowsShown));
  history.replaceState(null, '', `#${layout.id}?${query}`);
}

/** A link can name the arrangement and its settings: #tube?n=30000&width=120&lines=near */
function readAddress(): void {
  const [id, query = ''] = location.hash.slice(1).split('?');
  const asked = new URLSearchParams(query);
  layout = layoutById(id) ?? layout;
  const n = Number(asked.get('n'));
  if ((COUNTS as readonly number[]).includes(n)) count = n;
  const kept: Params = {};
  for (const [key, value] of asked) {
    if (key !== 'n' && key !== 'rows' && Number.isFinite(Number(value))) kept[key] = Number(value);
  }
  adopt(layout, kept);
  dots = asked.get('dots') !== 'off';
  const asksLines = asked.get('lines');
  const named =
    asksLines === 'rows' || asksLines === 'near' || asksLines === 'next' || asksLines === 'all';
  // A walk shows its path unless the address says not to.
  lines = named || (layout.path === true && asksLines !== 'off');
  linesLent = false;
  if (named) join = asksLines as Join;
  const asksRows = Number(asked.get('rows'));
  rowsShown = (ROW_STOPS as readonly number[]).includes(asksRows) ? asksRows : ROWS_AT_FIRST;
}

// Following a link, or going back and forward, lands here.
window.addEventListener('hashchange', () => {
  const was = layout;
  readAddress();
  place('morph');
  setHandling(layout.dim);
  if (was.dim !== layout.dim) goHome(layout.dim);
  refresh();
});

// ---- Every frame ----

const view: View = {
  viewProjection: new THREE.Matrix4().elements,
  rot: turner.matrix,
  flat: true,
  width: 1,
  height: 1,
};
const viewProjection = new THREE.Matrix4();
let lastTime = performance.now();
let now = 0;
const showMeter = import.meta.env.DEV || new URLSearchParams(location.search).has('fps');
let frames = 0;
let meterSince = 0;

function tick(time: number = performance.now()): void {
  // Capped, so coming back to a tab that was in the background does not jump.
  const dt = Math.min(Math.max(time - lastTime, 0) / 1000, 0.1);
  lastTime = time;
  now += dt;

  if (cloud.progress < 1) cloud.progress = Math.min(1, cloud.progress + dt / MORPH_SECONDS);
  cloud.sync();
  const eased = smooth(cloud.progress);
  sizeNow = sizeFrom + (sizeTo - sizeFrom) * eased;
  const rowsOn = linked?.rows !== undefined;
  // Thin lines need the dots to step back; the rows are wide enough to show through them.
  dotScale += ((lines && !rowsOn ? dotShrink : 1) - dotScale) * (1 - Math.exp(-6 * dt));
  cloud.uniforms.uSize.value = sizeNow;
  cloud.uniforms.uShrink.value = dotScale;
  frame.update(eased);

  const crowding = layout.path ? Math.min(1, PATH_OTHERS / count) ** 2 : 1;
  const othersGoal = others ? OTHERS[layout.dim] * crowding : 0;
  othersNow += (othersGoal - othersNow) * (1 - Math.exp(-6 * dt));
  cloud.uniforms.uOthers.value = othersNow;
  dotsNow += ((dots ? 1 : 0) - dotsNow) * (1 - Math.exp(-8 * dt));
  cloud.dotAlpha = dotsNow;

  if (relinkDue > 0) {
    // A slider is moving: the lines on screen belong to where it was.
    linesNow = Math.max(0, linesNow - dt * 10);
    if (now >= relinkDue) relink('now');
  } else if (linksWaiting) {
    // Fade out what is on screen, then swap while nothing shows.
    linesNow = Math.max(0, linesNow - dt * 6);
    if (linesNow <= 0.02) showLinks(linksWaiting);
  } else {
    // Lines that belong to one arrangement wait for the dots to land before they appear.
    const ready =
      linked !== null &&
      (linked.join === 'next' || linked.join === 'all' || cloud.progress > (rowsOn ? 0.93 : 0.85));
    const goal = lines && ready ? 1 : 0;
    linesNow += clamp(goal - linesNow, -dt * 6, dt * 3);
  }
  lineAlphaNow += (lineAlpha - lineAlphaNow) * (1 - Math.exp(-4 * dt));
  cloud.lineAlpha = rowsOn ? 0 : lineAlphaNow * linesNow;
  rowLines.alpha = rowsOn ? lineAlphaNow * linesNow : 0;
  cloud.uniforms.uRows.value = rowsShown;
  cloud.uniforms.uRowDim.value = rowsOn ? linesNow : 0;

  turner.update(dt, layout.dim, drift && !controls.isTurning());

  if (fly) {
    fly.t = Math.min(1, fly.t + dt / FLY_SECONDS);
    const e = smooth(fly.t);
    const arm = fly.fromArm.clone().lerp(fly.toArm, e);
    arm.setLength(fly.fromArm.length() + (fly.toArm.length() - fly.fromArm.length()) * e);
    orbit.target.copy(fly.fromTarget).multiplyScalar(1 - e);
    camera.position.copy(orbit.target).add(arm);
    if (fly.t >= 1) fly = null;
  }
  orbit.autoRotate = drift && layout.dim === 3 && !fly;
  orbit.update();

  camera.updateMatrixWorld();
  viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  view.viewProjection = viewProjection.elements;
  view.flat = turner.flat;
  view.width = window.innerWidth;
  view.height = window.innerHeight;

  const settled = cloud.progress >= 1 && !fly && !pointer.down && (dots || lines);
  const stale =
    (hovered >= 0 || hoveredRow >= 0) && !pointer.touch && pointer.inside && now - lastPick > 0.15;
  if (settled && (pointer.fresh || stale)) {
    pointer.fresh = false;
    lastPick = now;
    const rows = linked?.rows && linesNow > 0.5 ? linked.rows : undefined;
    // With the rows on show and the dots hidden, there is nothing but rows to point at.
    let found =
      rows && !dots
        ? -1
        : cloud.pick(view, pointer.x, pointer.y, pointer.touch ? 22 : 12, dots && othersNow > 0.01);
    // A number on one of the rows also tells of its row. Pointing at a row
    // anywhere else along it tells of the row alone.
    let row = -1;
    if (rows) {
      const shown = Math.min(rowsShown, rowLines.count);
      if (found >= 0 && cloud.rankOf(found) < shown) {
        row = cloud.rankOf(found);
      } else {
        row = rowLines.pick(view, pointer.x, pointer.y, pointer.touch ? 16 : 7, shown);
        if (row >= 0) found = -1;
      }
    }
    if (found !== hovered || row !== hoveredRow) {
      hovered = found;
      hoveredRow = row;
      rowLines.hot = row;
      const about = rows && row >= 0 ? describeRow(rows.list[row], rows.degree) : null;
      if (found >= 0) {
        const { head, body } = describeNumber(found, primes);
        readout.show(head, body, flags[found] === 1, about ? `On the row ${about.head}: ${about.body}` : '');
      } else if (about) {
        readout.show(about.head, about.body, true, '', false);
      } else {
        readout.hide();
      }
    }
  }
  if (hovered >= 0) {
    const at = cloud.screenOf(view, hovered);
    if (at) readout.moveTo(at.x, at.y);
    else drop();
  } else if (hoveredRow >= 0) {
    readout.moveTo(pointer.x, pointer.y);
  }

  renderer.render(scene, camera);

  if (showMeter) {
    frames++;
    if (now - meterSince >= 0.5) {
      meter.hidden = false;
      meter.textContent = `${Math.round(frames / (now - meterSince))} frames a second, ${formatNumber(count)} numbers`;
      frames = 0;
      meterSince = now;
    }
  }
}

// ---- Start ----

readAddress();
refresh();
resize();
place('snap');
setHandling(layout.dim);
goHome(layout.dim, true);
new ResizeObserver(resize).observe(panelRoot);
window.addEventListener('resize', resize);
renderer.setAnimationLoop(tick);
