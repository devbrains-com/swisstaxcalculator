import { geoIdentity, geoPath } from 'd3-geo';
import type { GeoContext, GeoPermissibleObjects } from 'd3-geo';
import { select } from 'd3-selection';
import 'd3-transition';
import { zoom as d3Zoom, zoomIdentity } from 'd3-zoom';
import type { ZoomBehavior, ZoomTransform } from 'd3-zoom';
import { feature, mesh } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { cantonCodeOfNumber, cantonName } from './cantons';
import { isMajorPlace, labelPriority, labelThreshold, placeLabels } from './labels';
import type { Box, LabelCandidate } from './labels';
import type { MapView } from './model';

/**
 * Canvas renderer of the tax map.
 *
 * The geometry (LV95, pre-projected) is projected once into a fixed reference frame and every
 * feature becomes one Path2D. Zooming, panning and resizing only change the canvas transform,
 * recoloring regroups the municipality paths by color and fills each group in one pass.
 */

/** Class colors: index 0 = no data, 1..7 = classes, 8 = skeleton */
export const NO_DATA = 0;
export const SKELETON = 8;

export interface MapPalette {
  /** Fill colors by class index (0 no data, 1..7, 8 skeleton) */
  classes: string[];
  lake: string;
  lakeLine: string;
  /** Municipality borders */
  mapLine: string;
  /** Canton borders */
  cantonLine: string;
  ink: string;
  /** Names of smaller places */
  inkSoft: string;
  inkMuted: string;
  surface: string;
  sans: string;
  mono: string;
}

interface Shape {
  id: number;
  path: Path2D;
  /** x0, y0, x1, y1 in the reference frame */
  bounds: [number, number, number, number];
  centroid: [number, number];
  /** Canton number of a municipality */
  canton: number;
  /** Where the name is placed (reference frame): the point farthest inside the land */
  label: [number, number];
  /** Permanent residents (rounded), 0 if unknown */
  population: number;
  /** Priority of the name, see labelPriority */
  priority: number;
  /** Cities and canton capitals: larger type */
  major: boolean;
}

export interface MapGeometry {
  municipalities: Shape[];
  cantons: Shape[];
  municipalityById: Map<number, Shape>;
  cantonById: Map<number, Shape>;
  /** Municipalities by the priority of their name, highest first */
  labelOrder: Shape[];
  lakes: Path2D;
  municipalityMesh: Path2D;
  cantonMesh: Path2D;
  border: Path2D;
  /** Size of the reference frame */
  width: number;
  height: number;
  /** LV95 coordinates -> reference frame */
  project: (point: [number, number]) => [number, number];
}

const REF_WIDTH = 1000;
const MIN_ZOOM = 1;
/** Duration of a zoom step (buttons, double click, double tap) */
const ZOOM_STEP_MS = 250;
const MAX_ZOOM = 24;

/** Parses the TopoJSON and builds all paths (about 20 ms) */
export const buildGeometry = (topology: Topology): MapGeometry => {
  const objects = topology.objects as Record<string, GeometryCollection>;
  const country = feature(topology, objects.country);
  // height of the reference frame from the aspect ratio of the (already projected) country
  const [[x0, y0], [x1, y1]] = geoPath(geoIdentity()).bounds(country);
  const height = Math.ceil((REF_WIDTH * (y1 - y0)) / (x1 - x0));
  const projection = geoIdentity().reflectY(true).fitSize([REF_WIDTH, height], country);
  const measure = geoPath(projection);

  const toPath = (object: GeoPermissibleObjects) => {
    const path = new Path2D();
    geoPath(projection, path as unknown as GeoContext)(object);
    return path;
  };
  // label points are quantized like the arcs (scripts/geo/build-labels.mjs)
  const quantum = topology.transform;
  const toShapes = (collection: GeometryCollection): Shape[] =>
    feature(topology, collection).features.map((f) => {
      const [[bx0, by0], [bx1, by1]] = measure.bounds(f);
      const id = Number(f.id);
      const centroid = measure.centroid(f);
      const { p, l } = (f.properties ?? {}) as { p?: number; l?: [number, number] };
      const population = p ?? 0;
      const label =
        l && quantum
          ? (projection([
              l[0] * quantum.scale[0] + quantum.translate[0],
              l[1] * quantum.scale[1] + quantum.translate[1]
            ]) as [number, number])
          : centroid;
      return {
        id,
        path: toPath(f),
        bounds: [bx0, by0, bx1, by1],
        centroid,
        canton: 0,
        label,
        population,
        priority: labelPriority(id, population),
        major: isMajorPlace(id, population)
      };
    });

  const municipalities = toShapes(objects.municipalities);
  const cantons = toShapes(objects.cantons);
  const lakes = new Path2D();
  for (const lake of feature(topology, objects.lakes).features) lakes.addPath(toPath(lake));

  return {
    municipalities,
    cantons,
    municipalityById: new Map(municipalities.map((shape) => [shape.id, shape])),
    cantonById: new Map(cantons.map((shape) => [shape.id, shape])),
    labelOrder: [...municipalities].sort((a, b) => b.priority - a.priority || a.id - b.id),
    lakes,
    municipalityMesh: toPath(mesh(topology, objects.municipalities, (a, b) => a !== b)),
    cantonMesh: toPath(mesh(topology, objects.cantons, (a, b) => a !== b)),
    border: toPath(mesh(topology, objects.cantons, (a, b) => a === b)),
    width: REF_WIDTH,
    height,
    project: (point) => projection(point) as [number, number]
  };
};

/** Offsets (px at zoom 1) of the canton abbreviations that do not fit on their centroid */
const cantonLabelOffsets: Record<string, [number, number]> = {
  BS: [-10, -10],
  BL: [6, 8],
  AI: [4, 6],
  AR: [-7, -8],
  NW: [5, 2],
  OW: [-5, 6],
  ZG: [1, 0],
  SH: [0, -2],
  GE: [-4, -12],
  SO: [-6, -2],
  FR: [-10, -10],
  NE: [0, 2],
  TI: [-4, -8],
  LU: [-4, -4],
  SZ: [4, 0],
  VD: [-18, 6],
  SG: [-14, 14]
};

export interface MapColoring {
  view: MapView;
  /** Class (1..7) of a municipality by BFS number, undefined = no data */
  municipalityClass: (bfs: number) => number | undefined;
  /** Class (1..7) of a canton by canton number */
  cantonClass: (canton: number) => number | undefined;
  /** Canton number of a municipality by BFS number */
  cantonOf: (bfs: number) => number | undefined;
}

export interface MapRendererOptions {
  /** Called after every zoom, pan or layout change (reposition overlays) */
  onTransform?: (transform: ZoomTransform, byUser: boolean) => void;
  reducedMotion?: () => boolean;
  /** A plain scroll over the full view went to the page instead of zooming the map */
  onScrollPast?: () => void;
  /** The zoom of a double click or double tap has ended */
  onDoubleZoomEnd?: () => void;
}

type Rgb = [number, number, number];

const parseColor = (color: string): Rgb => {
  const hex = color.trim().replace('#', '');
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
  }
  if (/^[0-9a-f]{3}$/i.test(hex)) {
    return [0, 1, 2].map((i) => parseInt(hex[i] + hex[i], 16)) as Rgb;
  }
  const match = color.match(/(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)/);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : [128, 128, 128];
};

const mix = (a: Rgb, b: Rgb, t: number) =>
  `rgb(${Math.round(a[0] + (b[0] - a[0]) * t)},${Math.round(a[1] + (b[1] - a[1]) * t)},${Math.round(
    a[2] + (b[2] - a[2]) * t
  )})`;

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

export const COLOR_TRANSITION_MS = 260;

export class TaxMapRenderer {
  readonly geometry: MapGeometry;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly hitCtx: CanvasRenderingContext2D;
  private readonly options: MapRendererOptions;
  private readonly zoomBehavior: ZoomBehavior<HTMLCanvasElement, unknown>;

  private palette: MapPalette;
  private rgb: Rgb[] = [];
  private width = 0;
  private height = 0;
  private dpr = 1;
  /** Fit of the reference frame into the canvas at zoom 1: screen = ref * scale + offset */
  private scale = 1;
  private offset: [number, number] = [0, 0];
  private transform: ZoomTransform = zoomIdentity;
  private fitted = false;
  private fitFrom: [number, number, number] = [1, 0, 0];
  private fitTo: [number, number, number] = [1, 0, 0];
  private fitStart = 0;
  private fitMs = 0;
  /** Largest fit at the current canvas size: the zoom limit is relative to it */
  private widestScale = 0;

  private view: MapView = 'g';
  private hasData = false;
  /** Displayed class per municipality shape: start and end of the running transition */
  private fromClass: Uint8Array;
  private toClass: Uint8Array;
  private cantonClass = new Uint8Array(27);
  private groups = new Map<number, Path2D>();
  private cantonGroups = new Map<number, Path2D>();
  /** Opacity of the municipality borders (1 in the municipality view) */
  private lineFrom = 0;
  private lineTo = 0;
  private transitionStart = 0;
  private transitionMs = 0;

  private highlightClass = 0;
  /** Framed canton of the municipality view: the rest of the country is faded */
  private focus?: Shape;
  private home?: Shape;
  private selected?: Shape;
  private hovered?: Shape;
  /** Rectangles (screen px) labels must not cover, e.g. the home pin */
  private reserved: Box[] = [];
  /** Municipality names by BFS number */
  private names = new Map<number, string>();
  /** Names that are always shown (compared places) */
  private pinnedLabels: Shape[] = [];
  /** Text widths by font and text (measureText is the expensive part of placing names) */
  private textWidths = new Map<string, number>();
  /** The web fonts are there: names are drawn (never in a fallback font, they would move) */
  private fontsReady = false;
  /** Duration of the last placement of the names in ms (diagnostics) */
  lastLabelMs = 0;

  private frame = 0;
  private lastScrollThrough = 0;
  private lastDoubleZoom = -Infinity;
  private lastWheelZoom = 0;
  private lastTouch = -Infinity;
  private destroyed = false;
  /** Duration of the last draw in ms (diagnostics) */
  lastDrawMs = 0;
  /** Called once after the next draw */
  private afterDraw: (() => void)[] = [];

  constructor(
    canvas: HTMLCanvasElement,
    geometry: MapGeometry,
    palette: MapPalette,
    options: MapRendererOptions = {}
  ) {
    this.canvas = canvas;
    this.geometry = geometry;
    this.options = options;
    this.palette = palette;
    this.ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    this.hitCtx = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D;
    this.fromClass = new Uint8Array(geometry.municipalities.length).fill(SKELETON);
    this.toClass = new Uint8Array(geometry.municipalities.length).fill(SKELETON);
    this.setPalette(palette);
    this.rebuildGroups();

    this.zoomBehavior = d3Zoom<HTMLCanvasElement, unknown>()
      .scaleExtent([MIN_ZOOM, MAX_ZOOM])
      // always listen to touches: a touch screen may only show up after the page has loaded
      .touchable(() => true)
      .filter((event: Event) => this.acceptZoomEvent(event))
      .on('zoom', (event) => {
        this.transform = event.transform;
        this.invalidate();
        this.options.onTransform?.(this.transform, Boolean(event.sourceEvent));
      });
    select(canvas).call(this.zoomBehavior).on('dblclick.zoom', null);
    canvas.addEventListener('touchstart', this.noteTouch, { passive: true });
    canvas.addEventListener('touchend', this.noteTouch, { passive: true });
    // The browser may drop the pixels of the canvas while the page is in the background (memory
    // of a hidden tab, iOS freezing the page, the GPU process restarting). Nothing on the map has
    // changed then, so nothing else would draw it again: draw it whenever the page comes back
    // (visible again, out of the back/forward cache, unfrozen, focused, context restored).
    canvas.addEventListener('contextrestored', this.redraw);
    document.addEventListener('visibilitychange', this.onVisibility);
    document.addEventListener('resume', this.redraw);
    window.addEventListener('pageshow', this.redraw);
    window.addEventListener('focus', this.redraw);
    // double click zooms in (animated); a double tap does the same, see zoomInAt
    select(canvas).on('dblclick', (event: MouseEvent) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      this.zoomInAt([event.clientX - rect.left, event.clientY - rect.top]);
    });
  }

  /** Zoom of a double click or double tap; both may report the same gesture, it zooms once */
  zoomInAt(point: [number, number]) {
    const now = performance.now();
    if (now - this.lastDoubleZoom < 450) return;
    this.lastDoubleZoom = now;
    this.zoomBy(2, point, true);
    // a pan would stop this zoom: whoever keeps a place in view does it again afterwards
    setTimeout(() => {
      if (!this.destroyed) this.options.onDoubleZoomEnd?.();
    }, ZOOM_STEP_MS + 30);
  }

  /** The zoom of a double click or tap is running: no other movement meanwhile */
  private get isDoubleZooming() {
    return performance.now() - this.lastDoubleZoom < ZOOM_STEP_MS + 20;
  }

  /**
   * The wheel must not trap the page. At the full view a plain scroll (mouse wheel, two fingers
   * on a trackpad) scrolls the page, zooming takes Ctrl or Cmd, which is also what a pinch on a
   * trackpad sends. Once zoomed in the wheel zooms; a scroll gesture that started outside the map
   * keeps scrolling the page, and zooming out at the full view scrolls on.
   */
  private acceptZoomEvent(event: Event) {
    if (event.type === 'wheel') {
      const wheel = event as WheelEvent;
      const now = performance.now();
      const scrolling = now - this.lastScrollThrough < 350;
      if (!wheel.ctrlKey && !wheel.metaKey && (scrolling || !this.isZoomed)) {
        // a scroll that starts on the map (not the end of zooming out): say how to zoom
        if (!scrolling && now - this.lastWheelZoom > 600) this.options.onScrollPast?.();
        this.lastScrollThrough = now;
        return false;
      }
      this.lastWheelZoom = now;
      return true;
    }
    // a tap also sends mouse events: they are not a second gesture (they would stop the zoom of
    // a double tap)
    if (event.type === 'mousedown')
      return (event as MouseEvent).button === 0 && performance.now() - this.lastTouch > 800;
    // Touch, the same at every zoom (cooperative gestures): one finger scrolls the page
    // (`touch-action: pan-y` on the canvas), two fingers move and pinch the map. d3-zoom takes all
    // current touches once the second finger is down, so the pinch starts with both of them.
    if (event.type === 'touchstart') return (event as TouchEvent).touches.length >= 2;
    return true;
  }

  private noteTouch = () => {
    this.lastTouch = performance.now();
  };

  /**
   * Draw again from scratch: a frame that was requested while the page was hidden may never have
   * come (a frozen page drops it, and `invalidate` would wait for it forever).
   */
  redraw = () => {
    if (this.destroyed) return;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.invalidate();
  };

  private onVisibility = () => {
    if (document.visibilityState === 'visible') this.redraw();
  };

  /** Tell the renderer that the page is being scrolled (wheel over the page, not the map) */
  notePageScroll() {
    this.lastScrollThrough = performance.now();
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.frame);
    select(this.canvas).on('.zoom', null).on('dblclick', null);
    this.canvas.removeEventListener('touchstart', this.noteTouch);
    this.canvas.removeEventListener('touchend', this.noteTouch);
    this.canvas.removeEventListener('contextrestored', this.redraw);
    document.removeEventListener('visibilitychange', this.onVisibility);
    document.removeEventListener('resume', this.redraw);
    window.removeEventListener('pageshow', this.redraw);
    window.removeEventListener('focus', this.redraw);
  }

  /* ───── configuration ───── */

  setPalette(palette: MapPalette) {
    this.palette = palette;
    this.rgb = palette.classes.map(parseColor);
    this.invalidate();
  }

  /**
   * Size of the canvas (CSS px) and the box the country has to fit in at zoom 1.
   * `pan` is the area (CSS px) the map may be moved in. With `animate` the map glides into
   * the new box (a panel opens beside it) instead of jumping.
   */
  layout(
    width: number,
    height: number,
    extent: [[number, number], [number, number]],
    pan: [[number, number], [number, number]] = [
      [0, 0],
      [width, height]
    ],
    animate = false
  ) {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const resized = width !== this.width || height !== this.height || dpr !== this.dpr;
    // The fit is below the zoom: moving the country by 150 px moves a map at zoom 10 by 1500 px.
    // Once the user has zoomed or panned, the place in the middle of the map stays where it is.
    const keep = this.fitted && !this.isHome;
    const previous = { scale: this.scale, k: this.transform.k };
    const anchor = this.toReference(this.width / 2, this.height / 2);
    if (resized) {
      this.widestScale = 0;
      this.width = width;
      this.height = height;
      this.dpr = dpr;
      this.canvas.width = Math.round(width * dpr);
      this.canvas.height = Math.round(height * dpr);
    }
    const [[x0, y0], [x1, y1]] = extent;
    const { width: gw, height: gh } = this.geometry;
    const scale = Math.max(0.01, Math.min((x1 - x0) / gw, (y1 - y0) / gh));
    const target: [number, number, number] = [
      scale,
      x0 + (x1 - x0 - gw * scale) / 2,
      y0 + (y1 - y0 - gh * scale) / 2
    ];
    const tween = animate && this.fitted && !resized && !keep && !this.options.reducedMotion?.();
    this.fitFrom = tween ? [this.scale, this.offset[0], this.offset[1]] : target;
    this.fitTo = target;
    this.fitStart = performance.now();
    this.fitMs = tween ? 380 : 0;
    this.fitted = true;
    this.applyFit(this.fitStart);
    // the closest zoom is the same on screen whatever the box is: a smaller fit zooms further
    this.widestScale = Math.max(this.widestScale, scale);
    const maxZoom = (MAX_ZOOM * this.widestScale) / scale;
    this.zoomBehavior
      .scaleExtent([MIN_ZOOM, maxZoom])
      .extent([
        [0, 0],
        [width, height]
      ])
      .translateExtent(pan);
    if (keep) {
      // same size on screen, same place in the middle: only the fit below changed
      const k = Math.min(maxZoom, (previous.k * previous.scale) / scale);
      const view = zoomIdentity
        .translate(
          width / 2 - (anchor[0] * scale + target[1]) * k,
          height / 2 - (anchor[1] * scale + target[2]) * k
        )
        .scale(k);
      const viewport: [[number, number], [number, number]] = [
        [0, 0],
        [width, height]
      ];
      const canvas = select(this.canvas);
      // the zoom event of this call draws and reports the transform
      if (k >= MIN_ZOOM) {
        canvas.call(
          this.zoomBehavior.transform,
          this.zoomBehavior.constrain()(view, viewport, pan)
        );
      } else {
        // the bigger box shows more than the whole country: from where it is to the full view
        canvas.call(this.zoomBehavior.transform, view);
        this.reset(380);
      }
      return;
    }
    this.invalidate();
    this.options.onTransform?.(this.transform, false);
  }

  /** Current fit of the running glide; returns true while it is running */
  private applyFit(now: number) {
    const t = this.fitMs ? Math.max(0, Math.min(1, (now - this.fitStart) / this.fitMs)) : 1;
    const e = easeInOut(t);
    const [fromScale, fromX, fromY] = this.fitFrom;
    const [toScale, toX, toY] = this.fitTo;
    this.scale = fromScale + (toScale - fromScale) * e;
    this.offset = [fromX + (toX - fromX) * e, fromY + (toY - fromY) * e];
    return t < 1;
  }

  /** New colors; animates from the displayed colors unless `animate` is false */
  setColoring(coloring: MapColoring, animate = true) {
    const { municipalities } = this.geometry;
    const now = performance.now();
    const progress = this.progress(now);
    // continue from the colors that are on screen: mid-transition keeps the nearer end
    const current = progress < 0.5 ? this.fromClass : this.toClass;
    const next = new Uint8Array(municipalities.length);
    this.cantonClass.fill(NO_DATA);
    for (const canton of this.geometry.cantons) {
      this.cantonClass[canton.id] = coloring.cantonClass(canton.id) ?? NO_DATA;
    }
    municipalities.forEach((shape, i) => {
      if (!shape.canton)
        shape.canton = coloring.cantonOf(shape.id) ?? this.cantonAt(shape.centroid);
      next[i] =
        coloring.view === 'k'
          ? this.cantonClass[shape.canton]
          : (coloring.municipalityClass(shape.id) ?? NO_DATA);
    });
    const lineNow = this.lineFrom + (this.lineTo - this.lineFrom) * easeInOut(progress);
    this.fromClass = Uint8Array.from(current);
    this.toClass = next;
    this.lineFrom = lineNow;
    this.lineTo = coloring.view === 'g' ? 1 : 0;
    this.view = coloring.view;
    this.hasData = true;
    const instant = !animate || this.options.reducedMotion?.();
    this.transitionStart = now;
    this.transitionMs = instant ? 0 : COLOR_TRANSITION_MS;
    if (instant) {
      this.fromClass = Uint8Array.from(next);
      this.lineFrom = this.lineTo;
    }
    this.rebuildGroups();
    this.invalidate();
  }

  setHighlightClass(cls: number) {
    if (cls === this.highlightClass) return;
    this.highlightClass = cls;
    this.invalidate();
  }

  /** Frames a canton (outlined, the other cantons faded); null removes the frame */
  setFocusCanton(canton: number | null) {
    const shape = canton === null ? undefined : this.geometry.cantonById.get(canton);
    if (shape === this.focus) return;
    this.focus = shape;
    this.invalidate();
  }

  setHome(bfs: number | null) {
    this.home = bfs === null ? undefined : this.geometry.municipalityById.get(bfs);
    this.invalidate();
  }

  setSelected(view: MapView, id: number | null) {
    this.selected = id === null ? undefined : this.shape(view, id);
    this.invalidate();
  }

  setHovered(view: MapView, id: number | null) {
    const shape = id === null ? undefined : this.shape(view, id);
    if (shape === this.hovered) return;
    this.hovered = shape;
    this.invalidate();
  }

  setReserved(rects: Box[]) {
    this.reserved = rects;
    this.invalidate();
  }

  /** Municipality names by BFS number (without the canton suffix) */
  setNames(names: Map<number, string>) {
    this.names = names;
    this.invalidate();
  }

  /** Municipalities whose name is always shown (compared places) */
  setPinnedLabels(ids: number[]) {
    this.pinnedLabels = ids
      .map((id) => this.geometry.municipalityById.get(id))
      .filter((shape): shape is Shape => shape !== undefined);
    this.invalidate();
  }

  /**
   * The web fonts have loaded (or will not): the names are measured and drawn from now on. Until
   * then the map shows its geography and colours without names: it does not wait for a font, and
   * no name is drawn in a fallback font and moved afterwards.
   */
  fontsChanged() {
    this.fontsReady = true;
    this.textWidths.clear();
    this.invalidate();
  }

  /** Resolves after the next frame was drawn (measurement) */
  whenDrawn() {
    return new Promise<void>((resolve) => {
      this.afterDraw.push(resolve);
      this.invalidate();
    });
  }

  /* ───── geometry queries ───── */

  private shape(view: MapView, id: number) {
    return view === 'k' ? this.geometry.cantonById.get(id) : this.geometry.municipalityById.get(id);
  }

  has(view: MapView, id: number) {
    return this.shape(view, id) !== undefined;
  }

  /** Reference frame -> screen (CSS px) */
  toScreen([x, y]: [number, number]): [number, number] {
    const t = this.transform;
    return [
      (x * this.scale + this.offset[0]) * t.k + t.x,
      (y * this.scale + this.offset[1]) * t.k + t.y
    ];
  }

  private toReference(x: number, y: number): [number, number] {
    const t = this.transform;
    return [
      ((x - t.x) / t.k - this.offset[0]) / this.scale,
      ((y - t.y) / t.k - this.offset[1]) / this.scale
    ];
  }

  /** Screen position of the centre of a municipality or canton */
  centroid(view: MapView, id: number): [number, number] | undefined {
    const shape = this.shape(view, id);
    return shape && this.toScreen(shape.centroid);
  }

  private hit(shapes: Shape[], x: number, y: number) {
    for (const shape of shapes) {
      const [x0, y0, x1, y1] = shape.bounds;
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      if (this.hitCtx.isPointInPath(shape.path, x, y)) return shape;
    }
    return undefined;
  }

  private cantonAt([x, y]: [number, number]) {
    return this.hit(this.geometry.cantons, x, y)?.id ?? 0;
  }

  /** Municipality (BFS number) or canton (number) at a screen position */
  pick(view: MapView, x: number, y: number): number | null {
    const [rx, ry] = this.toReference(x, y);
    const shape = this.hit(
      view === 'k' ? this.geometry.cantons : this.geometry.municipalities,
      rx,
      ry
    );
    return shape ? shape.id : null;
  }

  /** Municipality at LV95 coordinates (geolocation) */
  municipalityAt(east: number, north: number): number | null {
    const [x, y] = this.geometry.project([east, north]);
    return this.hit(this.geometry.municipalities, x, y)?.id ?? null;
  }

  /* ───── zoom ───── */

  get zoom() {
    return this.transform.k;
  }

  get isHome() {
    const t = this.transform;
    return !this.isZoomed && Math.abs(t.x) < 1 && Math.abs(t.y) < 1;
  }

  get isZoomed() {
    return this.transform.k > 1.001;
  }

  get isMaxZoom() {
    return this.transform.k >= this.zoomBehavior.scaleExtent()[1] - 0.1;
  }

  private animated(ms: number) {
    const selection = select(this.canvas);
    return this.options.reducedMotion?.() || ms === 0
      ? selection
      : (selection.transition().duration(ms) as unknown as typeof selection);
  }

  zoomBy(factor: number, point?: [number, number], byUser = false) {
    const before = this.transform.k;
    this.animated(ZOOM_STEP_MS).call(this.zoomBehavior.scaleBy, factor, point);
    if (byUser) {
      // programmatic zoom has no source event: report the target scale as a user zoom
      const [, maxZoom] = this.zoomBehavior.scaleExtent();
      const target = Math.max(MIN_ZOOM, Math.min(maxZoom, before * factor));
      this.options.onTransform?.(zoomIdentity.scale(target), true);
    }
  }

  panBy(dx: number, dy: number) {
    this.animated(0).call(
      this.zoomBehavior.translateBy,
      dx / this.transform.k,
      dy / this.transform.k
    );
  }

  reset(ms = 450) {
    this.animated(ms).call(this.zoomBehavior.transform, zoomIdentity);
  }

  /** Jump back to the full view without animation (after a resize) */
  resetNow() {
    select(this.canvas).call(this.zoomBehavior.transform, zoomIdentity);
  }

  /** Zooms to a municipality or canton; `focus` is the screen point it should be centred on */
  /**
   * Moves the shape to the focus point. `fill` is the share of the map the shape takes (default:
   * a place with its surroundings; a framed canton fills most of the free part of the map).
   */
  flyTo(
    view: MapView,
    id: number,
    focus: [number, number],
    maxZoom = view === 'k' ? 2.4 : 6,
    fill = 0.24,
    free: [number, number] = [this.width, this.height]
  ) {
    const shape = this.shape(view, id);
    if (!shape) return;
    const [x0, y0, x1, y1] = shape.bounds;
    // the fit the map glides to (a detail card may just have opened), not the one on screen
    const [scale, offsetX, offsetY] = this.fitTo;
    const w = (x1 - x0) * scale;
    const h = (y1 - y0) * scale;
    const k = Math.max(
      fill > 0.24 ? 1 : 1.6,
      Math.min(maxZoom, fill / Math.max(w / free[0], h / free[1]))
    );
    const cx = ((x0 + x1) / 2) * scale + offsetX;
    const cy = ((y0 + y1) / 2) * scale + offsetY;
    this.animated(650).call(
      this.zoomBehavior.transform,
      zoomIdentity.translate(focus[0], focus[1]).scale(k).translate(-cx, -cy)
    );
  }

  /** Moves the map vertically so the shape lies between top and bottom (screen px) */
  ensureVisible(view: MapView, id: number, top: number, bottom: number) {
    const point = this.centroid(view, id);
    if (!point || this.isDoubleZooming) return;
    const dy = point[1] > bottom ? bottom - point[1] : point[1] < top ? top - point[1] : 0;
    if (dy) this.animated(350).call(this.zoomBehavior.translateBy, 0, dy / this.transform.k);
  }

  /**
   * Moves the map to the left, as little as needed, so a selected shape is not below `cover`
   * (screen px, e.g. the detail card on the right). Of a shape larger than the free part only
   * the area around its centre (the pin and its label) has to be free. The pan limits apply.
   */
  uncover(view: MapView, id: number, cover: [number, number, number, number]) {
    const shape = this.shape(view, id);
    if (!shape || this.isDoubleZooming) return;
    // positions in the fit the map glides to (at the full view the country moves aside itself)
    const [scale, offsetX, offsetY] = this.fitTo;
    const t = this.transform;
    const screen = (x: number, y: number): [number, number] => [
      (x * scale + offsetX) * t.k + t.x,
      (y * scale + offsetY) * t.k + t.y
    ];
    const [cx, cy] = screen(...shape.centroid);
    const [x0, y0] = screen(shape.bounds[0], shape.bounds[1]);
    const [x1, y1] = screen(shape.bounds[2], shape.bounds[3]);
    // the shape, of a large one the part around its centre, and always the pin with its label
    const box = [
      Math.min(Math.max(x0, cx - 90), cx - 70),
      Math.min(Math.max(y0, cy - 60), cy - 12),
      Math.max(Math.min(x1, cx + 90), cx + 70),
      Math.max(Math.min(y1, cy + 60), cy + 36)
    ];
    const covered =
      box[0] < cover[2] && box[2] > cover[0] && box[1] < cover[3] && box[3] > cover[1];
    if (!covered) return;
    this.animated(320).call(this.zoomBehavior.translateBy, (cover[0] - box[2]) / t.k, 0);
  }

  /* ───── drawing ───── */

  private progress(now: number) {
    if (!this.transitionMs) return 1;
    return Math.max(0, Math.min(1, (now - this.transitionStart) / this.transitionMs));
  }

  /** Groups the municipality paths by (from, to) class: one fill per group */
  private rebuildGroups() {
    this.groups = new Map();
    this.geometry.municipalities.forEach((shape, i) => {
      const key = this.fromClass[i] * 16 + this.toClass[i];
      let group = this.groups.get(key);
      if (!group) this.groups.set(key, (group = new Path2D()));
      group.addPath(shape.path);
    });
    this.cantonGroups = new Map();
    for (const shape of this.geometry.cantons) {
      const cls = this.cantonClass[shape.id];
      let group = this.cantonGroups.get(cls);
      if (!group) this.cantonGroups.set(cls, (group = new Path2D()));
      group.addPath(shape.path);
    }
  }

  invalidate() {
    if (this.frame || this.destroyed) return;
    this.frame = requestAnimationFrame((now) => {
      this.frame = 0;
      this.draw(now);
    });
  }

  private draw(now: number) {
    const start = performance.now();
    const { ctx, dpr, palette, geometry } = this;
    if (!this.width || !this.height) return;
    const gliding = this.applyFit(now);
    if (gliding || this.fitMs) {
      if (!gliding) this.fitMs = 0;
      this.options.onTransform?.(this.transform, false);
    }
    const t = this.transform;
    const k = this.scale * t.k;
    const tx = this.offset[0] * t.k + t.x;
    const ty = this.offset[1] * t.k + t.y;
    /** One CSS pixel in reference units */
    const px = 1 / k;
    const progress = this.progress(now);
    const eased = easeInOut(progress);
    const running = progress < 1;
    const dim = 0.13;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * tx, dpr * ty);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // areas
    if (this.view === 'k' && !running && this.hasData) {
      for (const [cls, path] of this.cantonGroups) {
        ctx.globalAlpha = this.highlightClass && cls !== this.highlightClass ? dim : 1;
        ctx.fillStyle = palette.classes[cls];
        ctx.fill(path);
      }
    } else {
      for (const [key, path] of this.groups) {
        const from = key >> 4;
        const to = key & 15;
        ctx.globalAlpha = this.highlightClass && to !== this.highlightClass ? dim : 1;
        ctx.fillStyle =
          from === to || !running ? palette.classes[to] : mix(this.rgb[from], this.rgb[to], eased);
        ctx.fill(path);
      }
    }
    ctx.globalAlpha = 1;

    // municipality borders: thinner when the map is small, so the colors stay readable
    const lineAlpha = this.lineFrom + (this.lineTo - this.lineFrom) * eased;
    if (lineAlpha > 0.01) {
      ctx.globalAlpha = lineAlpha;
      ctx.strokeStyle = palette.mapLine;
      ctx.lineWidth = Math.max(0.2, Math.min(0.6, 0.42 * Math.sqrt(k / 0.75))) * px;
      ctx.stroke(geometry.municipalityMesh);
      ctx.globalAlpha = 1;
    }
    if (this.hasData) {
      ctx.strokeStyle = palette.cantonLine;
      ctx.lineWidth = (this.view === 'k' ? 1 : 0.9) * px;
      ctx.stroke(geometry.cantonMesh);
    }

    // a framed canton: the other cantons fade into the paper
    if (this.focus && this.view === 'g') {
      ctx.globalAlpha = 0.74;
      ctx.fillStyle = palette.surface;
      for (const canton of geometry.cantons) if (canton !== this.focus) ctx.fill(canton.path);
      ctx.globalAlpha = 1;
    }

    // lakes on top (municipality polygons include the lake surface)
    ctx.fillStyle = palette.lake;
    ctx.fill(geometry.lakes);
    ctx.strokeStyle = palette.lakeLine;
    ctx.lineWidth = 0.6 * px;
    ctx.stroke(geometry.lakes);

    if (this.hasData) {
      ctx.strokeStyle = palette.ink;
      ctx.lineWidth = 1.2 * px;
      ctx.stroke(geometry.border);
    }

    // outlines: selected, home, hovered
    const outline = (shape: Shape | undefined, halo: number, line: number) => {
      if (!shape) return;
      if (halo) {
        ctx.strokeStyle = palette.surface;
        ctx.lineWidth = halo * px;
        ctx.stroke(shape.path);
      }
      ctx.strokeStyle = palette.ink;
      ctx.lineWidth = line * px;
      ctx.stroke(shape.path);
    };
    if (this.focus && this.view === 'g') outline(this.focus, 4.2, 1.8);
    if (this.selected !== this.home) outline(this.selected, 4.6, 2.2);
    outline(this.home, 5.5, 2.6);
    if (this.hovered !== this.selected && this.hovered !== this.home) outline(this.hovered, 0, 1.6);

    if (this.hasData && this.fontsReady) this.drawLabels();

    this.lastDrawMs = performance.now() - start;
    if (this.afterDraw.length) {
      const callbacks = this.afterDraw;
      this.afterDraw = [];
      callbacks.forEach((callback) => callback());
    }
    if (running || gliding) this.invalidate();
  }

  /** Width of a text in a font, measured once */
  private textWidth(font: string, text: string) {
    const key = `${font}\n${text}`;
    let width = this.textWidths.get(key);
    if (width === undefined) {
      this.ctx.font = font;
      width = this.ctx.measureText(text).width;
      this.textWidths.set(key, width);
    }
    return width;
  }

  /**
   * Names on the map. Canton view: the abbreviations, the full names once zoomed in.
   * Municipality view: the home municipality and the compared places always, the others by
   * priority as far as the zoom allows and as long as they do not touch each other or a pin.
   */
  private drawLabels() {
    const started = performance.now();
    const { ctx, dpr, palette, geometry } = this;
    const zoom = this.transform.k;
    /** Screen px per reference unit */
    const k = this.scale * zoom;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    /** Crisp text: whole device pixels */
    const snap = (value: number) => Math.round(value * dpr) / dpr;

    type Label = LabelCandidate & { text: string; font: string; color: string };
    const candidates: Label[] = [];
    const draw = (labels: Label[], shown: number[]) => {
      const byId = new Map(labels.map((label) => [label.id, label]));
      ctx.strokeStyle = palette.surface;
      for (const id of shown) {
        const label = byId.get(id) as Label;
        const x = snap(label.x);
        const y = snap(label.y);
        ctx.font = label.font;
        // the halo in the colour of the paper keeps the name legible on every class colour
        ctx.lineWidth = 4;
        ctx.strokeText(label.text, x, y);
        ctx.fillStyle = label.color;
        ctx.fillText(label.text, x, y);
      }
    };

    if (this.view === 'k') {
      const codeFont = `600 ${k > 0.55 ? 11 : 10}px ${palette.mono}`;
      const nameFont = `500 11px ${palette.sans}`;
      const withNames = zoom >= 2;
      const names: Label[] = [];
      for (const canton of geometry.cantons) {
        const code = cantonCodeOfNumber(canton.id);
        if (!code) continue;
        const [cx, cy] = this.toScreen(canton.centroid);
        const off = cantonLabelOffsets[code] ?? [0, 0];
        const f = Math.min(zoom, 3) * Math.min(1, this.scale / 0.6);
        const x = cx + off[0] * f;
        const y = cy + off[1] * f;
        candidates.push({
          id: canton.id,
          x,
          y,
          width: this.textWidth(codeFont, code) + 2,
          height: 12,
          text: code,
          font: codeFont,
          color: palette.ink
        });
        if (withNames) {
          const name = cantonName(code);
          names.push({
            id: 100 + canton.id,
            x,
            y: y + 13,
            width: this.textWidth(nameFont, name),
            height: 12,
            text: name,
            font: nameFont,
            color: palette.inkSoft
          });
        }
      }
      const all = [...candidates, ...names];
      const shown = placeLabels(all, {
        reserved: this.reserved,
        // the abbreviations may stand at the edge, the full names must fit
        bounds: [-1e6, -1e6, 1e6, 1e6]
      }).filter((id) => {
        if (id < 100) return true;
        const label = names.find((name) => name.id === id) as Label;
        return label.x - label.width / 2 >= 4 && label.x + label.width / 2 <= this.width - 4;
      });
      draw(all, shown);
      this.lastLabelMs = performance.now() - started;
      return;
    }

    const majorFont = `600 12px ${palette.sans}`;
    const minorFont = `500 11px ${palette.sans}`;
    const pinnedFont = `650 12px ${palette.sans}`;
    const bounds: Box = [4, 4, this.width - 4, this.height - 4];
    const margin = 40;
    const visible = (x: number, y: number) =>
      x > -margin && x < this.width + margin && y > -margin && y < this.height + margin;
    const used = new Set<Shape>();
    const add = (
      shape: Shape,
      at: [number, number],
      font: string,
      color: string,
      forced = false
    ) => {
      const text = this.names.get(shape.id);
      if (!text) return;
      used.add(shape);
      candidates.push({
        id: shape.id,
        x: at[0],
        y: at[1],
        width: this.textWidth(font, text),
        height: font === minorFont ? 12 : 13,
        forced,
        text,
        font,
        color
      });
    };
    // the selected place is named by its pin (an overlay of the page)
    if (this.selected) used.add(this.selected);
    if (this.home && this.home !== this.selected) {
      // below the "Du" pin, which stands on the centroid
      const [x, y] = this.toScreen(this.home.centroid);
      add(this.home, [x, y + 16], pinnedFont, palette.ink, true);
    }
    for (const shape of this.pinnedLabels) {
      if (used.has(shape)) continue;
      const at = this.toScreen(shape.label);
      if (visible(...at)) add(shape, at, pinnedFont, palette.ink, true);
    }
    const threshold = labelThreshold(k, this.width);
    const focus = this.focus?.id;
    for (const shape of geometry.labelOrder) {
      if (shape.priority < threshold) break;
      if (used.has(shape) || (focus !== undefined && shape.canton !== focus)) continue;
      const at = this.toScreen(shape.label);
      if (!visible(...at)) continue;
      if (shape.major) add(shape, at, majorFont, palette.ink);
      else add(shape, at, minorFont, palette.inkSoft);
    }
    draw(candidates, placeLabels(candidates, { reserved: this.reserved, bounds, padding: 3 }));
    this.lastLabelMs = performance.now() - started;
  }
}

export type { ZoomTransform };
