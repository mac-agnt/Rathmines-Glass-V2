/* MapLibre and its stylesheet, split out so LiveMap can load them on demand:
   nothing here ships until the first map is on screen. */
import "maplibre-gl/dist/maplibre-gl.css";
export { AttributionControl, Map, Marker, NavigationControl } from "maplibre-gl";
