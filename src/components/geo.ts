import { GEO } from "../logic/data";
import type { LatLng } from "./LiveMap";

/* Typed views of GEO in data.js: the real coordinates behind every map. */

export type GeoSite = { name: string; at: LatLng; moving: boolean };

export const PLACES: Record<string, LatLng> = Object.fromEntries(
  Object.entries(GEO.places as Record<string, number[]>).map(([k, v]) => [k, [v[0], v[1]] as LatLng]),
);

export const SITES: Record<string, GeoSite[]> = Object.fromEntries(
  Object.entries(GEO.sites as Record<string, (string | number | boolean)[][]>).map(([k, rows]) => [
    k,
    rows.map((r) => ({ name: String(r[0]), at: [Number(r[1]), Number(r[2])] as LatLng, moving: r[3] === true })),
  ]),
);
