"use client";

import { useEffect } from "react";
import L from "leaflet";
import { MapContainer, Marker, Polyline, TileLayer, useMap, useMapEvents } from "react-leaflet";
import type { GeoPoint } from "@/lib/geo";
import "leaflet/dist/leaflet.css";

export type MapStop = GeoPoint & {
  id: string;
  label: string;
  reached: boolean;
};

function FitRoute({
  points,
  user,
  active,
}: {
  points: GeoPoint[];
  user: GeoPoint | null;
  active: boolean;
}) {
  const map = useMap();
  useEffect(() => {
    if (!active) return;
    map.invalidateSize();
    const all = user ? [...points, user] : points;
    if (all.length === 0) {
      map.setView([40.4168, -3.7038], 13);
      return;
    }
    if (all.length === 1) {
      map.setView([all[0].lat, all[0].lng], 16);
      return;
    }
    map.fitBounds(
      all.map((point) => [point.lat, point.lng] as [number, number]),
      { padding: [28, 28] },
    );
  }, [map, points, user, active]);
  return null;
}

function MapClick({
  enabled,
  onPick,
}: {
  enabled: boolean;
  onPick: (point: GeoPoint) => void;
}) {
  useMapEvents({
    click(event) {
      if (!enabled) return;
      onPick({ lat: event.latlng.lat, lng: event.latlng.lng });
    },
  });
  return null;
}

function stopIcon(index: number, reached: boolean, active: boolean) {
  const background = reached ? "#047857" : active ? "#b45309" : "#1c1917";
  return L.divIcon({
    className: "",
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    html: `<div style="width:32px;height:32px;border-radius:999px;background:${background};color:white;display:flex;align-items:center;justify-content:center;font:700 14px sans-serif;border:2px solid white">${index + 1}</div>`,
  });
}

const userIcon = L.divIcon({
  className: "",
  iconSize: [22, 22],
  iconAnchor: [11, 11],
  html: `<div style="width:22px;height:22px;border-radius:999px;background:#2563eb;border:3px solid white;box-shadow:0 0 0 2px #2563eb"></div>`,
});

export function RouteMap({
  stops,
  path,
  user,
  activeIndex,
  active,
  canPick,
  onPick,
}: {
  stops: MapStop[];
  path: GeoPoint[];
  user: GeoPoint | null;
  activeIndex: number;
  active: boolean;
  canPick: boolean;
  onPick: (point: GeoPoint) => void;
}) {
  return (
    <MapContainer
      center={[40.4168, -3.7038]}
      zoom={13}
      className="h-72 w-full rounded-2xl md:h-[28rem]"
      scrollWheelZoom
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitRoute points={stops} user={user} active={active} />
      <MapClick enabled={canPick} onPick={onPick} />
      {path.length > 1 ? (
        <Polyline positions={path.map((point) => [point.lat, point.lng])} color="#047857" weight={5} />
      ) : null}
      {stops.map((stop, index) => (
        <Marker
          key={stop.id}
          position={[stop.lat, stop.lng]}
          icon={stopIcon(index, stop.reached, index === activeIndex)}
          title={stop.label}
        />
      ))}
      {user ? <Marker position={[user.lat, user.lng]} icon={userIcon} title="Tu posición" /> : null}
    </MapContainer>
  );
}
