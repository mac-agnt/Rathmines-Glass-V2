import "../styles/scale.css";

/* Whole-app scaling: the app is drawn once, for a screen BASE_W wide, and the whole thing grows or
   shrinks to fit the window it is in. A bigger screen shows the same layout larger, a smaller one
   shows it smaller, and the shape of the window decides how much room the layout gets:

   - As wide as the base, give or take SNAP: nothing is scaled. This is the screen it was drawn on.
   - Wider or narrower: everything scales with the width, so the layout keeps its composition.
   - Wide and short (an ultrawide, a squat window): the height sets the scale instead, so at least
     MIN_H of the layout's height is always on screen and the spare width gives pages more room.
   - Too narrow to shrink further (below MIN): the scale holds and the layout reflows, the way it
     already does for a small window. Phones are never scaled; they get the phone layout as it is.

   How: <body> is laid out at the layout's own size (--app-w by --app-h) and drawn through one
   transform (--ui-scale). Everything inside keeps working in the layout's own pixels, because
   this file also makes the browser report positions in those pixels: element rects, pointer
   coordinates, the window's size and the pixel density. So code that measures and places things
   (menus, the rail highlight, drags, the graph, the maps) needs no changes and must not correct
   for the scale itself.

   Switching it: `?scale=off` turns scaling off for the tab, `?scale=on` forces it on and
   `?scale=auto` goes back to the default. By default it is on, except in an automated browser
   (a test driver, or the Claude desktop app's built-in browser): those tools read positions from
   the page and click in real screen pixels, so on a scaled page they would click the wrong place.

   In CSS, use the layout's size, never the window's: `calc(N * var(--avh))` and `var(--avw)` for
   viewport units, and `@container app (max-width: …)` for breakpoints (styles/scale.css). */

const BASE_W = 1440; // the width the app is drawn for
const MIN_H = 720; // the least of the layout's height a window may show
const SNAP = 0.04; // within 4% of the base width, leave it exactly as drawn
const MIN = 0.8; // below this text gets too small: hold the scale and let the layout reflow
const MAX = 2; // above this the layout gets more room instead of more size
const PHONE = 640; // narrower than this is never scaled
const TABLET = 820; // between the two, the scale eases back to 1

let k = 1;
let layoutW = 0;
let layoutH = 0;

/** How much the app is scaled right now: 1 is as drawn. */
export const uiScale = () => k;

/* on | off for this tab when the address said so, otherwise the default (see the note above). */
const enabled = (() => {
  if (typeof window === "undefined") return false;
  let kept: string | null = null;
  try {
    const asked = new URLSearchParams(window.location.search).get("scale");
    if (asked === "on" || asked === "off") window.sessionStorage.setItem("pulse.scale", asked);
    else if (asked === "auto") window.sessionStorage.removeItem("pulse.scale");
    kept = window.sessionStorage.getItem("pulse.scale");
  } catch {
    // No storage (a locked-down frame): fall through to the default.
  }
  if (kept === "on") return true;
  if (kept === "off") return false;
  return !(window.navigator.webdriver || /\bClaude\//.test(window.navigator.userAgent));
})();

function pick(w: number, h: number): number {
  if (!enabled) return 1;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  if (w < PHONE || (coarse && Math.min(w, h) < 600)) return 1;
  const r = w / BASE_W;
  let s = r > 1 + SNAP ? r / (1 + SNAP) : r < 1 - SNAP ? r / (1 - SNAP) : 1;
  s = Math.min(s, h / MIN_H);
  s = Math.max(MIN, Math.min(MAX, s));
  if (w < TABLET) s = 1 + (s - 1) * ((w - PHONE) / (TABLET - PHONE));
  return s;
}

function apply() {
  const root = document.documentElement;
  const w = root.clientWidth;
  const h = root.clientHeight;
  if (!w || !h) return;
  // A whole number of layout pixels across, so the scaled page meets the window's edge exactly.
  const across = Math.max(1, Math.round(w / pick(w, h)));
  k = Math.abs(w / across - 1) < 0.004 ? 1 : w / across;
  layoutW = w / k;
  layoutH = h / k;
  root.style.setProperty("--ui-scale", String(+k.toFixed(5)));
  root.style.setProperty("--app-w", layoutW + "px");
  root.style.setProperty("--app-h", layoutH + "px");
  root.style.setProperty("--avw", layoutW / 100 + "px");
  root.style.setProperty("--avh", layoutH / 100 + "px");
  root.toggleAttribute("data-ui-scaled", k !== 1);
}

/* The browser measures in window pixels; the app thinks in layout pixels. These make the two agree
   by reporting everything in layout pixels. At scale 1 each of them hands back the browser's own
   value untouched. */
function install() {
  const getter = (target: object, key: string) => Object.getOwnPropertyDescriptor(target, key)?.get;
  const scaled = (proto: object, keys: string[]) => {
    for (const key of keys) {
      const desc = Object.getOwnPropertyDescriptor(proto, key);
      const get = desc?.get;
      if (!desc || !get) continue;
      Object.defineProperty(proto, key, {
        ...desc,
        get(this: unknown) {
          const v = get.call(this) as number;
          return k === 1 ? v : v / k;
        },
      });
    }
  };

  // Where an element is.
  const elementRect = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const r = elementRect.call(this);
    return k === 1 ? r : new DOMRect(r.x / k, r.y / k, r.width / k, r.height / k);
  };
  const rangeRect = Range.prototype.getBoundingClientRect;
  Range.prototype.getBoundingClientRect = function (this: Range) {
    const r = rangeRect.call(this);
    return k === 1 ? r : new DOMRect(r.x / k, r.y / k, r.width / k, r.height / k);
  };

  // Where the pointer is.
  scaled(MouseEvent.prototype, ["clientX", "clientY", "pageX", "pageY", "x", "y", "movementX", "movementY"]);
  if (typeof Touch !== "undefined") scaled(Touch.prototype, ["clientX", "clientY", "pageX", "pageY"]);

  // What is under a point.
  const at = Document.prototype.elementFromPoint;
  Document.prototype.elementFromPoint = function (this: Document, x: number, y: number) {
    return at.call(this, x * k, y * k);
  };
  const allAt = Document.prototype.elementsFromPoint;
  Document.prototype.elementsFromPoint = function (this: Document, x: number, y: number) {
    return allAt.call(this, x * k, y * k);
  };

  // How big the window is, and how dense its pixels are (so canvases and maps stay sharp when scaled).
  const innerW = getter(window, "innerWidth");
  const innerH = getter(window, "innerHeight");
  const density = getter(window, "devicePixelRatio");
  if (innerW) Object.defineProperty(window, "innerWidth", { configurable: true, enumerable: true, get: () => (k === 1 ? innerW.call(window) : Math.round(layoutW)) });
  if (innerH) Object.defineProperty(window, "innerHeight", { configurable: true, enumerable: true, get: () => (k === 1 ? innerH.call(window) : Math.round(layoutH)) });
  if (density) Object.defineProperty(window, "devicePixelRatio", { configurable: true, enumerable: true, get: () => (density.call(window) as number) * k });
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  install();
  apply();
  // Registered before anything else in the app, so every other resize handler sees the new scale.
  window.addEventListener("resize", apply);
  window.addEventListener("orientationchange", apply);
}
