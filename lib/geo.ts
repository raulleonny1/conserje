import type { TravelMode } from "@/lib/types";

export type { TravelMode };

export type GeoPoint = {
  lat: number;
  lng: number;
};

export type PlaceHit = {
  id: string;
  label: string;
  lat: number;
  lng: number;
};

export function modeLabel(mode: TravelMode): string {
  if (mode === "coche") return "En coche";
  if (mode === "autobus") return "En autobús";
  if (mode === "tren") return "En tren";
  return "Andando";
}

export function isTransit(mode: TravelMode): boolean {
  return mode === "autobus" || mode === "tren";
}

const EARTH_M = 6371000;

export function distanceMeters(from: GeoPoint, to: GeoPoint): number {
  const lat1 = (from.lat * Math.PI) / 180;
  const lat2 = (to.lat * Math.PI) / 180;
  const dLat = lat2 - lat1;
  const dLng = ((to.lng - from.lng) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters)) return "";
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(meters < 10000 ? 1 : 0)} km`;
}

export function arriveRadius(accuracy: number | null): number {
  const safe = accuracy && Number.isFinite(accuracy) ? accuracy : 25;
  return Math.min(80, Math.max(35, safe));
}

type NominatimRow = {
  place_id?: number;
  display_name?: string;
  name?: string;
  lat?: string;
  lon?: string;
  category?: string;
  type?: string;
};

function transitKind(row: NominatimRow): string | null {
  if (row.category === "railway" && (row.type === "station" || row.type === "halt" || row.type === "stop")) {
    return "Estación";
  }
  if (row.category === "building" && row.type === "train_station") return "Estación";
  if (row.category === "highway" && row.type === "bus_stop") return "Parada";
  if (row.category === "amenity" && row.type === "bus_station") return "Estación";
  if (row.category === "public_transport") {
    return row.type === "platform" || row.type === "stop_position" ? "Parada" : "Estación";
  }
  return null;
}

function simplifyPlaceQuery(query: string): string {
  return query
    .replace(
      /\b(metro|estación|estacion|tren|cercanías|cercanias|parada|autobús|autobus|bus|intercambiador)\b/gi,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
}

async function nominatimSearch(query: string): Promise<NominatimRow[]> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "8");
  url.searchParams.set("addressdetails", "0");
  url.searchParams.set("accept-language", "es");
  url.searchParams.set("q", query);
  const response = await fetch(url.toString(), {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error("No se ha podido buscar ese sitio. Inténtalo de nuevo.");
  return (await response.json()) as NominatimRow[];
}

function rankPlace(row: NominatimRow, mode: TravelMode): number {
  const kind = transitKind(row);
  if (mode === "tren") {
    if (kind === "Estación") return 0;
    if (kind === "Parada") return 1;
    return 2;
  }
  if (mode === "autobus") {
    if (kind === "Parada") return 0;
    if (kind === "Estación") return 1;
    return 2;
  }
  return kind ? 1 : 0;
}

export async function searchPlaces(query: string, mode: TravelMode = "andar"): Promise<PlaceHit[]> {
  const clean = query.replace(/\s+/g, " ").trim();
  if (clean.length < 3) throw new Error("Escribe al menos 3 letras de la calle, estación o sitio.");
  const rows = [...(await nominatimSearch(clean))];
  const simplified = simplifyPlaceQuery(clean);
  if (simplified.length >= 3 && simplified.toLowerCase() !== clean.toLowerCase()) {
    rows.push(...(await nominatimSearch(simplified)));
  }
  const seen = new Set<string>();
  return rows
    .map((row, index) => {
      const kind = transitKind(row);
      const display = typeof row.display_name === "string" ? row.display_name : clean;
      return {
        id: String(row.place_id ?? `${index}-${row.lat}-${row.lon}`),
        label: kind ? `${kind} · ${display}` : display,
        lat: Number(row.lat),
        lng: Number(row.lon),
        rank: rankPlace(row, mode),
      };
    })
    .filter((row) => {
      if (!Number.isFinite(row.lat) || !Number.isFinite(row.lng) || seen.has(row.id)) return false;
      seen.add(row.id);
      return true;
    })
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 8)
    .map((hit) => ({
      id: hit.id,
      label: hit.label,
      lat: hit.lat,
      lng: hit.lng,
    }));
}

export async function placeAt(point: GeoPoint): Promise<string> {
  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("accept-language", "es");
  url.searchParams.set("lat", String(point.lat));
  url.searchParams.set("lon", String(point.lng));
  const response = await fetch(url.toString(), { headers: { Accept: "application/json" } });
  if (!response.ok) return "Punto en el mapa";
  const data = (await response.json()) as { display_name?: string };
  return typeof data.display_name === "string" && data.display_name.trim()
    ? data.display_name
    : "Punto en el mapa";
}

export async function fetchRoutePath(
  points: GeoPoint[],
  mode: TravelMode,
): Promise<GeoPoint[]> {
  if (points.length < 2) return points;
  if (isTransit(mode)) return points;
  const profile = mode === "coche" ? "driving" : "foot";
  const coords = points.map((point) => `${point.lng},${point.lat}`).join(";");
  const url = `https://router.project-osrm.org/route/v1/${profile}/${coords}?overview=full&geometries=geojson`;
  const response = await fetch(url);
  if (!response.ok) return points;
  const data = (await response.json()) as {
    routes?: Array<{ geometry?: { coordinates?: Array<[number, number]> } }>;
  };
  const line = data.routes?.[0]?.geometry?.coordinates;
  if (!line?.length) return points;
  return line.map(([lng, lat]) => ({ lat, lng }));
}

export function googleMapsUrl(points: GeoPoint[], mode: TravelMode): string | null {
  if (points.length === 0) return null;
  const travel = mode === "coche" ? "driving" : isTransit(mode) ? "transit" : "walking";
  if (points.length === 1) {
    return `https://www.google.com/maps/dir/?api=1&destination=${points[0].lat},${points[0].lng}&travelmode=${travel}`;
  }
  const origin = points[0];
  const destination = points[points.length - 1];
  const middle = points.slice(1, -1).slice(0, 8);
  const url = new URL("https://www.google.com/maps/dir/");
  url.searchParams.set("api", "1");
  url.searchParams.set("origin", `${origin.lat},${origin.lng}`);
  url.searchParams.set("destination", `${destination.lat},${destination.lng}`);
  url.searchParams.set("travelmode", travel);
  if (middle.length > 0) {
    url.searchParams.set(
      "waypoints",
      middle.map((point) => `${point.lat},${point.lng}`).join("|"),
    );
  }
  return url.toString();
}
