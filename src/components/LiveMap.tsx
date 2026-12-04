import { useEffect, useRef, useState } from "react";
import type { ExpressionSpecification, LayerSpecification, Map as MLMap, Marker as MLMarker } from "maplibre-gl";
import "../styles/livemap.css";
import "../styles/livemap-mover.css";

/* A real map. OpenFreeMap vector tiles (free, no key, fine for commercial use),
   drawn by MapLibre and recoloured from the page's theme tokens so the map sits
   in its card like the rest of Pulse on every theme. MapLibre loads with the
   first map on screen, not with the app.
   Places are the big markers (a location and its job count). Sites hang off their
   place on a dashed route, and moving dots travel those routes unless motion is reduced.
   The map has a fixed height, so the card never jumps while tiles load. */

export type LatLng = [number, number];
export type MapPlace = { key: string; name: string; at: LatLng; color: string; count?: number; weight?: number };
export type MapSite = { name: string; at: LatLng; place: string; moving?: boolean };

type Props = {
  places: MapPlace[];
  sites?: MapSite[];
  /** The place in focus: everything belonging to the others fades back. */
  active?: string | null;
  onActive?: (key: string | null) => void;
  /** Height in px. Ignored in compact mode, which fills its parent. */
  height?: number;
  /** A still thumbnail: no labels, controls, routes or gestures. */
  compact?: boolean;
  label: string;
};

const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";
const loadLib = () => import("./maplib");

/* ── colour: read the theme, mix opaque map colours from it ─────────────── */

type RGBA = [number, number, number, number];
function parse(c: string): RGBA {
  const rgb = c.match(/rgba?\(([^)]+)\)/);
  if (rgb) {
    const p = rgb[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  }
  const srgb = c.match(/color\(srgb ([^)]+)\)/);
  if (srgb) {
    const p = srgb[1].split(/[\s/]+/).filter(Boolean).map(Number);
    return [p[0] * 255, p[1] * 255, p[2] * 255, p.length > 3 ? p[3] : 1];
  }
  return [128, 128, 128, 1];
}
/** Any CSS colour, var() included, as the browser resolves it inside el. */
function resolve(el: HTMLElement, value: string): RGBA {
  const probe = document.createElement("span");
  probe.style.display = "none";
  probe.style.color = value;
  el.appendChild(probe);
  const c = getComputedStyle(probe).color;
  probe.remove();
  return parse(c);
}
const over = (top: RGBA, base: RGBA): RGBA => [0, 1, 2].map((i) => top[i] * top[3] + base[i] * (1 - top[3])).concat(1) as RGBA;
const mix = (a: RGBA, b: RGBA, t: number): RGBA => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t).concat(1) as RGBA;
const rgb = (c: RGBA) => `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`;
const lum = (c: RGBA) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;

type Palette = Record<"land" | "water" | "park" | "resid" | "building" | "casing" | "minor" | "major" | "motor" | "rail" | "boundary" | "label" | "strong" | "road" | "waterLabel", string> & { dark: boolean };
function palette(el: HTMLElement): Palette {
  const page = over(resolve(el, "var(--panel, var(--bg))"), [128, 128, 128, 1]);
  const land = over(resolve(el, "var(--surface)"), page);
  const bg = over(resolve(el, "var(--bg)"), page);
  const ink = resolve(el, "var(--ink)");
  const accent = resolve(el, "var(--accent)");
  const dark = lum(land) < 0.5;
  const water = mix(dark ? bg : mix(bg, land, 0.4), accent, dark ? 0.06 : 0.09);
  const toward = (t: number) => rgb(mix(land, ink, t));
  return {
    dark,
    land: rgb(land),
    water: rgb(water),
    park: toward(0.025),
    resid: toward(0.015),
    building: toward(0.05),
    casing: toward(0.035),
    minor: toward(dark ? 0.09 : 0.1),
    major: toward(dark ? 0.15 : 0.17),
    motor: toward(dark ? 0.22 : 0.25),
    rail: toward(0.12),
    boundary: toward(0.3),
    label: toward(0.5),
    strong: toward(0.74),
    road: toward(0.42),
    waterLabel: rgb(mix(water, ink, 0.38)),
  };
}

/** Repaint the basemap from the palette. Keyed on OpenMapTiles layer names. */
function recolor(map: MLMap, p: Palette, compact: boolean) {
  const layers = (map.getStyle()?.layers || []) as LayerSpecification[];
  for (const l of layers) {
    const id = l.id;
    if (id.startsWith("lm-")) continue;
    const paint = (prop: string, value: string) => {
      try {
        map.setPaintProperty(id, prop, value);
      } catch {
        /* that layer has no such property */
      }
    };
    const hide = () => map.setLayoutProperty(id, "visibility", "none");
    if (l.type === "background") paint("background-color", p.land);
    else if (l.type === "raster" || l.type === "hillshade") hide();
    else if (l.type === "fill") {
      const c = /water/.test(id) ? p.water : /building/.test(id) ? p.building : /residential/.test(id) ? p.resid
        : /aeroway/.test(id) ? p.minor : /pier/.test(id) ? p.land : p.park;
      paint("fill-color", c);
      paint("fill-outline-color", c);
    } else if (l.type === "line") {
      const c = /waterway/.test(id) ? p.water : /boundary/.test(id) ? p.boundary : /rail/.test(id) ? p.rail
        : /casing/.test(id) ? p.casing : /motorway/.test(id) && !/subtle/.test(id) ? p.motor
          : /major/.test(id) && !/subtle/.test(id) ? p.major : /pier/.test(id) ? p.land : p.minor;
      paint("line-color", c);
    } else if (l.type === "symbol") {
      if (compact || /shield|airport|poi|village|town|state|country|label_other/.test(id)) {
        hide();
        continue;
      }
      const water = /water/.test(id);
      paint("text-color", water ? p.waterLabel : /city|country|state|town/.test(id) ? p.strong : /highway|road/.test(id) ? p.road : p.label);
      paint("text-halo-color", water ? p.water : p.land);
    }
  }
}

/* ── routes: a gentle curve from a place to each of its sites ──────────── */

function curve(a: LatLng, b: LatLng, n = 32): [number, number][] {
  const [ay, ax] = a, [by, bx] = b;
  const cx = (ax + bx) / 2 + (by - ay) * 0.22, cy = (ay + by) / 2 - (bx - ax) * 0.22;
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([u * u * ax + 2 * u * t * cx + t * t * bx, u * u * ay + 2 * u * t * cy + t * t * by]);
  }
  return out;
}
const along = (path: [number, number][], t: number): [number, number] => {
  const f = t * (path.length - 1), i = Math.min(path.length - 2, Math.floor(f)), k = f - i;
  return [path[i][0] + (path[i + 1][0] - path[i][0]) * k, path[i][1] + (path[i + 1][1] - path[i][1]) * k];
};
const still = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ── the component ─────────────────────────────────────────────────────── */

export default function LiveMap({ places, sites = [], active = null, onActive, height = 260, compact = false, label }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const libRef = useRef<Awaited<ReturnType<typeof loadLib>> | null>(null);
  const markers = useRef<{ el: HTMLElement; m: MLMarker; place: string }[]>([]);
  const movers = useRef<{ m: MLMarker; path: [number, number][]; period: number; offset: number; el: HTMLElement; place: string }[]>([]);
  const fitted = useRef("");
  /* What the map should frame, and whether the viewer has moved it since. */
  const boundsRef = useRef<[[number, number], [number, number]] | null>(null);
  const userMoved = useRef(false);
  const [moved, setMoved] = useState(false);
  const onActiveRef = useRef(onActive);
  onActiveRef.current = onActive;
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [dark, setDark] = useState(true);
  /* Bumped on a theme switch, so routes and markers pick up the new colours. */
  const [themeTick, setThemeTick] = useState(0);

  /* Frame every place and site. Skipped while the box is too small to frame anything,
     which is what left the map zoomed out over half the province. */
  const fitView = (animate = false) => {
    const map = mapRef.current, el = box.current, b = boundsRef.current;
    if (!map || !el || !b) return;
    const w = el.clientWidth, h = el.clientHeight;
    if (w < 80 || h < 60) return;
    const pad = compact ? 6 : { top: Math.min(48, h * 0.18), bottom: Math.min(40, h * 0.16), left: Math.min(40, w * 0.1), right: Math.min(48, w * 0.12) };
    map.fitBounds(b, { padding: pad, maxZoom: 11, animate, duration: animate ? 450 : 0 });
  };
  const showAll = () => {
    userMoved.current = false;
    setMoved(false);
    fitView(!still());
  };

  // Everything the markers depend on, as one string, so a re-render with equal data does nothing.
  const sig = JSON.stringify([places.map((p) => [p.key, p.name, p.at, p.color, p.count, p.weight]), compact ? [] : sites.map((s) => [s.name, s.at, s.place, s.moving])]);

  /* Create the map once. */
  useEffect(() => {
    let dead = false;
    let observer: MutationObserver | null = null;
    const el = box.current;
    if (!el) return;
    // A new map has to load before markers go on it, even if the last one had.
    setState("loading");
    loadLib()
      .then((lib) => {
        if (dead || !box.current) return;
        libRef.current = lib;
        const pts = places.map((p) => p.at).concat(compact ? [] : sites.map((s) => s.at));
        const lats = pts.map((p) => p[0]), lngs = pts.map((p) => p[1]);
        const bounds: [[number, number], [number, number]] = pts.length
          ? [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]]
          : [[-8.75, 51.75], [-8.2, 52.15]];
        boundsRef.current = bounds;
        // Framing waits for the box to have its real size (see fitView); this is only a starting point.
        const map = new lib.Map({
          container: el,
          style: STYLE_URL,
          center: [(bounds[0][0] + bounds[1][0]) / 2, (bounds[0][1] + bounds[1][1]) / 2],
          zoom: 8,
          interactive: !compact,
          attributionControl: false,
          cooperativeGestures: !compact,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          maxPitch: 0,
          renderWorldCopies: false,
        });
        mapRef.current = map;
        fitted.current = JSON.stringify(bounds);
        // Only the viewer's own drags, scrolls and zoom clicks count as moving the map.
        map.on("movestart", (e) => {
          if (!(e as { originalEvent?: unknown }).originalEvent || userMoved.current) return;
          userMoved.current = true;
          setMoved(true);
        });
        if (!compact) {
          map.addControl(new lib.AttributionControl({ compact: false }), "bottom-right");
          map.addControl(new lib.NavigationControl({ showCompass: false }), "top-right");
          map.touchZoomRotate.disableRotation();
        }
        const paint = () => {
          if (!box.current) return;
          const p = palette(box.current);
          setDark(p.dark);
          recolor(map, p, compact);
        };
        map.on("load", () => {
          if (dead) return;
          paint();
          fitView();
          setState("ready");
        });
        map.on("error", (e) => {
          // A tile can fail on a flaky connection and the map still works; only the style failing is fatal.
          if (!map.isStyleLoaded() && !dead) setState((s) => (s === "ready" ? s : "failed"));
          void e;
        });
        // Theme switches repaint the basemap and the routes.
        const themed = el.closest("[data-theme]");
        if (themed) {
          observer = new MutationObserver(() => {
            // isStyleLoaded() stays false while tiles stream, so try the repaint regardless.
            try {
              paint();
            } catch {
              return;
            }
            setThemeTick((t) => t + 1);
          });
          observer.observe(themed, { attributes: true, attributeFilter: ["data-theme", "style"] });
        }
      })
      .catch(() => !dead && setState("failed"));
    // A card that grows, shrinks or appears re-frames the map, until the viewer has moved it.
    const ro = new ResizeObserver(() => {
      mapRef.current?.resize();
      if (!userMoved.current) fitView();
    });
    ro.observe(el);
    return () => {
      dead = true;
      ro.disconnect();
      observer?.disconnect();
      markers.current.forEach((x) => x.m.remove());
      movers.current.forEach((x) => x.m.remove());
      markers.current = [];
      movers.current = [];
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // The map is built once per mount; data changes flow through the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compact]);

  /* Places, sites, routes and moving dots: rebuilt when the data changes. */
  useEffect(() => {
    const map = mapRef.current, lib = libRef.current, el = box.current;
    if (state !== "ready" || !map || !lib || !el) return;
    markers.current.forEach((x) => x.m.remove());
    movers.current.forEach((x) => x.m.remove());
    markers.current = [];
    movers.current = [];

    const colorOf = new Map(places.map((p) => [p.key, p.color]));
    const maxWeight = Math.max(1, ...places.map((p) => p.weight ?? p.count ?? 1));

    if (!compact) {
      // Routes first, so the markers sit on top of them.
      const features = sites.flatMap((s) => {
        const from = places.find((p) => p.key === s.place);
        return from ? [{ type: "Feature" as const, properties: { place: s.place, color: rgb(resolve(el, colorOf.get(s.place) || "var(--dim)")) }, geometry: { type: "LineString" as const, coordinates: curve(from.at, s.at) } }] : [];
      });
      const data = { type: "FeatureCollection" as const, features };
      const src = map.getSource("lm-routes") as { setData?: (d: unknown) => void } | undefined;
      if (src && src.setData) src.setData(data);
      else {
        map.addSource("lm-routes", { type: "geojson", data });
        const firstLabel = (map.getStyle().layers || []).find((l) => l.type === "symbol")?.id;
        const color: ExpressionSpecification = ["get", "color"];
        map.addLayer({ id: "lm-routes", type: "line", source: "lm-routes", paint: { "line-color": color, "line-width": 1.4, "line-opacity": 0.55, "line-dasharray": [2, 2.5] }, layout: { "line-cap": "round" } }, firstLabel);
      }

      sites.forEach((s) => {
        const pin = document.createElement("div");
        pin.className = "lm-site";
        pin.style.setProperty("--c", colorOf.get(s.place) || "var(--dim)");
        pin.dataset.tip = s.name;
        pin.setAttribute("aria-hidden", "true");
        markers.current.push({ el: pin, m: new lib.Marker({ element: pin }).setLngLat([s.at[1], s.at[0]]).addTo(map), place: s.place });
      });
    }

    // Moving dots first, so a location and its count always sit on top of them.
    if (!compact) {
      sites.forEach((s, i) => {
        if (!s.moving) return;
        const from = places.find((p) => p.key === s.place);
        if (!from) return;
        const path = curve(from.at, s.at);
        const dot = document.createElement("div");
        dot.className = "lm-mover";
        dot.style.setProperty("--c", colorOf.get(s.place) || "var(--dim)");
        dot.setAttribute("aria-hidden", "true");
        const at = along(path, 0.5);
        movers.current.push({ m: new lib.Marker({ element: dot }).setLngLat(at).addTo(map), path, period: (6 + (i % 5)) * 1400, offset: i * 900, el: dot, place: s.place });
      });
    }
    // Names go on the open side: west of the middle to the left, east to the right, else below.
    const lngs = places.map((p) => p.at[1]);
    const mid = (Math.min(...lngs) + Math.max(...lngs)) / 2, spread = Math.max(...lngs) - Math.min(...lngs) || 1;
    places.forEach((p) => {
      const node = document.createElement("div");
      const side = Math.abs(p.at[1] - mid) < spread * 0.2 ? "" : p.at[1] < mid ? " is-left" : " is-right";
      node.className = compact ? "lm-place is-dot" : "lm-place" + side;
      const size = compact ? 9 : Math.round(18 + 12 * Math.sqrt((p.weight ?? p.count ?? 1) / maxWeight));
      node.style.setProperty("--c", p.color);
      node.style.setProperty("--s", size + "px");
      node.style.setProperty("--t", lum(resolve(el, p.color)) > 0.55 ? "rgb(11,12,11)" : "rgb(255,255,255)");
      if (!compact) {
        node.innerHTML = `<span class="lm-halo"></span><span class="lm-node"></span><span class="lm-name"></span>`;
        (node.querySelector(".lm-node") as HTMLElement).textContent = p.count != null ? String(p.count) : "";
        (node.querySelector(".lm-name") as HTMLElement).textContent = p.name;
        node.addEventListener("pointerenter", () => onActiveRef.current?.(p.key));
        node.setAttribute("aria-hidden", "true");
      }
      markers.current.push({ el: node, m: new lib.Marker({ element: node }).setLngLat([p.at[1], p.at[0]]).addTo(map), place: p.key });
    });

    // MapLibre labels every marker as a "Map marker" button. Ours are decoration; the list under the map carries the facts.
    markers.current.concat(movers.current.map((x) => ({ el: x.el, m: x.m, place: x.place }))).forEach((x) => {
      x.el.removeAttribute("role");
      x.el.removeAttribute("aria-label");
    });
    // Keep the view on everything when the places themselves move (a re-skin); never on a count change.
    const pts = places.map((p) => p.at).concat(compact ? [] : sites.map((s) => s.at));
    if (pts.length) {
      const lats = pts.map((p) => p[0]), lngs = pts.map((p) => p[1]);
      const b: [[number, number], [number, number]] = [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
      const key = JSON.stringify(b);
      boundsRef.current = b;
      if (key !== fitted.current) {
        fitted.current = key;
        userMoved.current = false;
        setMoved(false);
        fitView();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, sig, themeTick]);

  /* Dots travel their routes; still under reduced motion, paused off screen. */
  useEffect(() => {
    if (state !== "ready" || compact || still()) return;
    let raf = 0, visible = true, last = 0;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    if (box.current) io.observe(box.current);
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (!visible || document.hidden || now - last < 33) return;
      last = now;
      movers.current.forEach((v) => {
        const ph = ((now + v.offset) % v.period) / v.period;
        v.m.setLngLat(along(v.path, ph < 0.5 ? ph * 2 : (1 - ph) * 2));
      });
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [state, sig, compact, themeTick]);

  /* Focus one place: the rest fade back. */
  useEffect(() => {
    const map = mapRef.current;
    if (state !== "ready" || !map) return;
    markers.current.forEach((x) => x.el.classList.toggle("is-off", active !== null && x.place !== active));
    movers.current.forEach((x) => x.el.classList.toggle("is-off", active !== null && x.place !== active));
    if (map.getLayer("lm-routes")) {
      const focus: ExpressionSpecification = ["case", ["==", ["get", "place"], active || ""], 0.9, 0.12];
      map.setPaintProperty("lm-routes", "line-opacity", active ? focus : 0.55);
    }
  }, [state, active, sig, themeTick]);

  return (
    <div
      className={"lm" + (compact ? " is-compact" : "") + (dark ? " is-dark" : "") + (state === "ready" ? " is-ready" : "")}
      style={compact ? undefined : { height }}
      onPointerLeave={() => onActive?.(null)}
    >
      <div ref={box} className="lm-canvas" role={compact ? "presentation" : "region"} aria-label={compact ? undefined : label} />
      {state === "loading" && <div className="lm-skel" aria-hidden="true" />}
      {state === "failed" && (
        <div className="lm-fail">
          <b>The map didn't load</b>
          {!compact && <span>Check the connection, then reload the page.</span>}
        </div>
      )}
      {compact && <span className="lm-credit">© OpenStreetMap</span>}
      {!compact && moved && state === "ready" && (
        <button type="button" className="lm-fit" onClick={showAll}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5" />
          </svg>
          Show all
        </button>
      )}
      {!compact && (
        <ul className="lm-sr">
          {places.map((p) => (
            <li key={p.key}>
              {p.name}
              {p.count != null ? ", " + p.count + " jobs" : ""}: {sites.filter((s) => s.place === p.key).map((s) => s.name + (s.moving ? " (team on the way)" : "")).join(", ")}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
