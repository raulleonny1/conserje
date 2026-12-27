"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { ErrorNote } from "@/components/ErrorNote";
import {
  arriveRadius,
  distanceMeters,
  fetchRoutePath,
  formatDistance,
  googleMapsUrl,
  modeLabel,
  placeAt,
  searchPlaces,
  type GeoPoint,
  type PlaceHit,
} from "@/lib/geo";
import { firebaseErrorMessage } from "@/lib/errors";
import { deleteRoute, saveRoute, subscribeRoutes } from "@/lib/tasks";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "@/lib/styles";
import type { RouteStop, SavedRoute, TravelMode } from "@/lib/types";

const RouteMap = dynamic(() => import("@/components/RouteMap").then((mod) => mod.RouteMap), {
  ssr: false,
  loading: () => (
    <p className="flex h-72 items-center justify-center rounded-2xl border-2 border-stone-300 text-lg text-stone-700 dark:border-stone-600 dark:text-stone-300 md:h-[28rem]">
      Cargando mapa…
    </p>
  ),
});

function stopRole(index: number, total: number): string {
  if (index === 0) return "Salida";
  if (index === total - 1 && total > 1) return "Llegada";
  return "Paso";
}

function newStopId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function RouteView({ uid, active }: { uid: string; active: boolean }) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<PlaceHit[]>([]);
  const [stops, setStops] = useState<RouteStop[]>([]);
  const [mode, setMode] = useState<TravelMode>("andar");
  const [path, setPath] = useState<GeoPoint[]>([]);
  const [saved, setSaved] = useState<SavedRoute[] | null>(null);
  const [routeName, setRouteName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const [user, setUser] = useState<(GeoPoint & { accuracy: number | null }) | null>(null);
  const [reachedCount, setReachedCount] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const watchId = useRef<number | null>(null);
  const lastRouteAt = useRef(0);
  const lastRouteFrom = useRef<GeoPoint | null>(null);
  const reachedRef = useRef(0);
  const stopsRef = useRef<RouteStop[]>([]);
  const modeRef = useRef<TravelMode>("andar");
  useEffect(() => {
    stopsRef.current = stops;
    modeRef.current = mode;
  }, [stops, mode]);

  useEffect(() => {
    return subscribeRoutes(
      uid,
      (routes) => setSaved(routes),
      (caught) => {
        setError(firebaseErrorMessage(caught));
        setSaved((current) => current ?? []);
      },
    );
  }, [uid]);

  useEffect(() => {
    return () => {
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    };
  }, []);

  const nextIndex = navigating ? reachedCount : -1;
  const nextStop = nextIndex >= 0 && nextIndex < stops.length ? stops[nextIndex] : null;
  const remaining = nextStop && user ? distanceMeters(user, nextStop) : null;
  const mapsUrl = googleMapsUrl(stops, mode);

  const mapStops = useMemo(
    () =>
      stops.map((stop, index) => ({
        ...stop,
        reached: navigating && index < reachedCount,
      })),
    [stops, navigating, reachedCount],
  );

  async function drawPath(points: GeoPoint[], travel: TravelMode) {
    if (points.length < 2) {
      setPath(points);
      return;
    }
    try {
      setPath(await fetchRoutePath(points, travel));
    } catch {
      setPath(points);
    }
  }

  async function onSearch() {
    setError(null);
    setBusy(true);
    try {
      const found = await searchPlaces(query, mode);
      setHits(found);
      if (found.length === 0) setError("No he encontrado ese sitio. Prueba con la calle y la ciudad.");
    } catch (caught) {
      setHits([]);
      setError(caught instanceof Error ? caught.message : firebaseErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  function addStop(stop: RouteStop) {
    const next = [...stopsRef.current, stop];
    stopsRef.current = next;
    setStops(next);
    setHits([]);
    setQuery("");
    setNotice(null);
    if (!navigating) void drawPath(next, modeRef.current);
  }

  function addHit(hit: PlaceHit) {
    addStop({ id: newStopId(), label: hit.label, lat: hit.lat, lng: hit.lng });
  }

  async function addMapPoint(point: GeoPoint) {
    if (navigating) return;
    setError(null);
    let label = "Punto en el mapa";
    try {
      label = await placeAt(point);
    } catch {
      label = "Punto en el mapa";
    }
    addStop({ id: newStopId(), label, lat: point.lat, lng: point.lng });
  }

  function addMyLocation() {
    setError(null);
    if (!navigator.geolocation) {
      setError("Este aparato no puede usar el GPS.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const point = { lat: position.coords.latitude, lng: position.coords.longitude };
        void addMapPoint(point);
      },
      () => setError("No se ha podido leer tu ubicación."),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  function moveStop(index: number, direction: -1 | 1) {
    const next = [...stops];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    setStops(next);
    if (!navigating) void drawPath(next, mode);
  }

  function removeStop(id: string) {
    const next = stops.filter((item) => item.id !== id);
    setStops(next);
    if (!navigating) void drawPath(next, mode);
  }

  function changeMode(next: TravelMode) {
    setMode(next);
    if (!navigating) void drawPath(stops, next);
  }

  async function refreshLiveRoute(from: GeoPoint, remainingStops: RouteStop[], travel: TravelMode) {
    const now = Date.now();
    const moved = lastRouteFrom.current ? distanceMeters(lastRouteFrom.current, from) : Infinity;
    if (now - lastRouteAt.current < 20000 && moved < 40) return;
    lastRouteAt.current = now;
    lastRouteFrom.current = from;
    await drawPath([from, ...remainingStops], travel);
  }

  function applyPosition(position: GeolocationPosition) {
    const currentStops = stopsRef.current;
    const nextUser = {
      lat: position.coords.latitude,
      lng: position.coords.longitude,
      accuracy: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null,
    };
    setUser(nextUser);
    let reached = reachedRef.current;
    const radius = arriveRadius(nextUser.accuracy);
    while (reached < currentStops.length && distanceMeters(nextUser, currentStops[reached]) <= radius) {
      reached += 1;
    }
    if (reached !== reachedRef.current) {
      const arrived = currentStops[reached - 1];
      if (reached >= currentStops.length) {
        setNotice("Has llegado al final de la ruta.");
      } else if (arrived) {
        setNotice(`Has llegado a ${arrived.label}. Siguiente: ${currentStops[reached].label}`);
      }
      reachedRef.current = reached;
      setReachedCount(reached);
    }
    const stillGoing = currentStops.slice(reached);
    if (stillGoing.length > 0) void refreshLiveRoute(nextUser, stillGoing, modeRef.current);
    else setPath([]);
  }

  function startWatch() {
    if (!navigator.geolocation) {
      setError("Este aparato no puede usar el GPS.");
      return;
    }
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = navigator.geolocation.watchPosition(
      (position) => applyPosition(position),
      () => setError("No se ha podido leer el GPS. Activa la ubicación y vuelve a pulsar Empezar."),
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 },
    );
  }

  function onStart() {
    setError(null);
    if (stops.length === 0) {
      setError("Añade al menos un sitio, calle o estación.");
      return;
    }
    reachedRef.current = 0;
    setReachedCount(0);
    setNotice("Buscando tu posición…");
    setNavigating(true);
    lastRouteAt.current = 0;
    lastRouteFrom.current = null;
    startWatch();
  }

  function onStop() {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    setNavigating(false);
    setNotice(null);
    void drawPath(stops, mode);
  }

  async function onSave() {
    setError(null);
    setBusy(true);
    try {
      const id = await saveRoute(uid, { name: routeName, mode, stops }, editingId ?? undefined);
      setEditingId(id);
      setNotice("Ruta guardada.");
    } catch (caught) {
      setError(caught instanceof Error && !("code" in caught) ? caught.message : firebaseErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  function loadRoute(route: SavedRoute) {
    onStop();
    setStops(route.stops);
    setMode(route.mode);
    setRouteName(route.name);
    setEditingId(route.id);
    setReachedCount(0);
    setHits([]);
    void drawPath(route.stops, route.mode);
  }

  async function onDelete(route: SavedRoute) {
    setError(null);
    try {
      await deleteRoute(uid, route);
      if (editingId === route.id) setEditingId(null);
    } catch (caught) {
      setError(firebaseErrorMessage(caught));
    }
  }

  return (
    <section className="flex flex-col gap-5">
      <header>
        <h1 className="text-3xl font-bold">Ruta</h1>
        <p className="mt-1 text-base text-stone-700 dark:text-stone-300">
          Elige cómo vas: andando, en coche, en autobús o en tren. Luego coloca la salida, las
          calles o estaciones en el orden del viaje, y la llegada. Puedes buscarlas o tocarlas en el
          mapa. Al pulsar Empezar, el GPS te lleva por esos puntos mientras la app está abierta.
        </p>
      </header>
      <ErrorNote message={error} />
      {notice ? (
        <p className="rounded-2xl border-2 border-emerald-700 bg-emerald-50 px-4 py-3 text-base font-semibold text-emerald-900 dark:border-emerald-400 dark:bg-emerald-950 dark:text-emerald-100">
          {notice}
        </p>
      ) : null}
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-4">
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void onSearch();
            }}
          >
            <label className="flex flex-col gap-2 text-base font-semibold">
              Calle, estación o sitio
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Ejemplo: Tirso de Molina Madrid"
                className={`${inputClass} h-14`}
              />
            </label>
            <button type="submit" disabled={busy} className={primaryButtonClass}>
              {busy ? "Buscando…" : "Buscar"}
            </button>
            <button type="button" disabled={navigating} onClick={addMyLocation} className={`${secondaryButtonClass} w-full`}>
              Añadir mi ubicación
            </button>
          </form>
          {hits.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {hits.map((hit) => (
                <li key={hit.id}>
                  <button
                    type="button"
                    onClick={() => addHit(hit)}
                    className={`${secondaryButtonClass} h-auto min-h-14 w-full justify-start py-3 text-left`}
                  >
                    {hit.label}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <fieldset className="flex flex-col gap-2">
            <legend className="text-base font-semibold">Cómo vas</legend>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["andar", "Andando"],
                  ["coche", "En coche"],
                  ["autobus", "En autobús"],
                  ["tren", "En tren"],
                ] as Array<[TravelMode, string]>
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={mode === value}
                  onClick={() => changeMode(value)}
                  className={`h-14 rounded-2xl border-2 text-lg font-semibold ${
                    mode === value
                      ? "border-emerald-700 bg-emerald-700 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-stone-950"
                      : "border-stone-400 bg-white text-stone-950 dark:border-stone-500 dark:bg-stone-900 dark:text-stone-50"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
          {stops.length === 0 ? (
            <p className="rounded-2xl border-2 border-dashed border-stone-400 px-4 py-6 text-center text-base text-stone-800 dark:border-stone-500 dark:text-stone-200">
              Todavía no hay puntos. Busca o toca en el mapa la salida, luego cada calle o estación, y al final la llegada.
            </p>
          ) : (
            <>
            <p className="text-base text-stone-700 dark:text-stone-300">
              El primero es la salida y el último la llegada. Usa Subir y Bajar para dejar el recorrido como quieres.
            </p>
            <ol className="flex flex-col gap-2">
              {stops.map((stop, index) => (
                <li
                  key={stop.id}
                  className="rounded-2xl border-2 border-stone-300 bg-white p-3 dark:border-stone-600 dark:bg-stone-900"
                >
                  <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                    {index + 1} · {stopRole(index, stops.length)}
                    {navigating && index < reachedCount ? " · llegado" : ""}
                    {navigating && index === reachedCount ? " · siguiente" : ""}
                  </p>
                  <p className="mt-1 text-base font-medium">{stop.label}</p>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={navigating || index === 0}
                      onClick={() => moveStop(index, -1)}
                      className={`${secondaryButtonClass} disabled:opacity-40`}
                    >
                      Subir
                    </button>
                    <button
                      type="button"
                      disabled={navigating || index === stops.length - 1}
                      onClick={() => moveStop(index, 1)}
                      className={`${secondaryButtonClass} disabled:opacity-40`}
                    >
                      Bajar
                    </button>
                    <button
                      type="button"
                      disabled={navigating}
                      onClick={() => removeStop(stop.id)}
                      className={`${secondaryButtonClass} disabled:opacity-40`}
                    >
                      Quitar
                    </button>
                  </div>
                </li>
              ))}
            </ol>
            </>
          )}
          {navigating ? (
            <div className="rounded-2xl border-2 border-stone-300 bg-white p-4 dark:border-stone-600 dark:bg-stone-900">
              <p className="text-base font-semibold">Ahora</p>
              {nextStop ? (
                <>
                  <p className="mt-1 text-lg font-bold">{nextStop.label}</p>
                  <p className="mt-1 text-base text-stone-700 dark:text-stone-300">
                    {remaining === null ? "Esperando el GPS…" : `Faltan ${formatDistance(remaining)}`}
                  </p>
                </>
              ) : (
                <p className="mt-1 text-lg font-bold">Ruta terminada</p>
              )}
              <button type="button" onClick={onStop} className={`${secondaryButtonClass} mt-3 w-full`}>
                Terminar
              </button>
            </div>
          ) : (
            <button type="button" onClick={onStart} className={primaryButtonClass}>
              Empezar
            </button>
          )}
          {mapsUrl ? (
            <a href={mapsUrl} target="_blank" rel="noreferrer" className={`${secondaryButtonClass} w-full`}>
              Abrir en Google Maps
            </a>
          ) : null}
          <label className="flex flex-col gap-2 text-base font-semibold">
            Nombre para guardar la ruta
            <input
              value={routeName}
              maxLength={80}
              onChange={(event) => setRouteName(event.target.value)}
              className={`${inputClass} h-14`}
            />
          </label>
          <button type="button" disabled={busy} onClick={() => void onSave()} className={secondaryButtonClass}>
            Guardar ruta
          </button>
          <div className="flex flex-col gap-2">
            <h2 className="text-lg font-bold">Rutas guardadas</h2>
            {saved === null ? (
              <p className="text-base text-stone-700 dark:text-stone-300">Cargando rutas…</p>
            ) : saved.length === 0 ? (
              <p className="text-base text-stone-700 dark:text-stone-300">Aún no hay rutas guardadas.</p>
            ) : (
              saved.map((route) => (
                <div
                  key={route.id}
                  className="rounded-2xl border-2 border-stone-300 bg-white p-3 dark:border-stone-600 dark:bg-stone-900"
                >
                  <p className="text-base font-bold">{route.name}</p>
                  <p className="text-sm text-stone-700 dark:text-stone-300">
                    {route.stops.length} puntos · {modeLabel(route.mode)}
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => loadRoute(route)} className={secondaryButtonClass}>
                      Abrir
                    </button>
                    <button type="button" onClick={() => void onDelete(route)} className={secondaryButtonClass}>
                      Eliminar
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-base font-semibold">Toca el mapa para añadir el siguiente punto</p>
          <RouteMap
            stops={mapStops}
            path={path}
            user={user}
            activeIndex={nextIndex}
            active={active}
            canPick={!navigating}
            onPick={(point) => void addMapPoint(point)}
          />
        </div>
      </div>
    </section>
  );
}
