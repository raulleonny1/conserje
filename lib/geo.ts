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

export type TravelMode = "andar" | "coche";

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

export async function searchPlaces(query: string): Promise<PlaceHit[]> {
  const clean = query.replace(/\s+/g, " ").trim();
  if (clean.length < 3) throw new Error("Escribe al menos 3 letras de la calle, estación o sitio.");
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "6");
  url.searchParams.set("addressdetails", "0");
  url.searchParams.set("accept-language", "es");
  url.searchParams.set("q", clean);
  const response = await fetch(url.toString(), {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error("No se ha podido buscar ese sitio. Inténtalo de nuevo.");
  const rows = (await response.json()) as Array<{
    place_id?: number;
    display_name?: string;
    lat?: string;
    lon?: string;
  }>;
  return rows
    .map((row, index) => ({
      id: String(row.place_id ?? index),
      label: typeof row.display_name === "string" ? row.display_name : clean,
      lat: Number(row.lat),
      lng: Number(row.lon),
    }))
    .filter((row) => Number.isFinite(row.lat) && Number.isFinite(row.lng));
}

export async function fetchRoutePath(
  points: GeoPoint[],
  mode: TravelMode,
): Promise<GeoPoint[]> {
  if (points.length < 2) return points;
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
  const travel = mode === "coche" ? "driving" : "walking";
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
