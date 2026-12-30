import type { BuildingConfig, Resident } from "@/lib/types";
import { portalLabels, unitLabels } from "@/lib/building";

export function residentFloorLabels(building: BuildingConfig): string[] {
  return Array.from({ length: building.floorCount }, (_, index) => `Piso ${index + 1}`);
}

export function residentPlace(resident: Pick<Resident, "portal" | "floor" | "unit">): string {
  const door = `Puerta ${resident.unit}`;
  return resident.portal ? `${resident.portal} · ${resident.floor} · ${door}` : `${resident.floor} · ${door}`;
}

export function residentFitsBuilding(resident: Resident, building: BuildingConfig): boolean {
  const floors = residentFloorLabels(building);
  const units = unitLabels(building);
  const portals = portalLabels(building);
  if (!floors.includes(resident.floor) || !units.includes(resident.unit)) return false;
  if (!building.hasPortals) return resident.portal === null;
  return Boolean(resident.portal && portals.includes(resident.portal));
}

export function residentsAt(
  residents: Resident[],
  portal: string | null,
  floor: string | null,
  unit: string | null,
): Resident[] {
  if (!floor || !unit) return [];
  return residents.filter(
    (resident) =>
      resident.floor === floor &&
      resident.unit === unit &&
      (resident.portal ?? null) === (portal ?? null),
  );
}

export function searchResidents(residents: Resident[], query: string): Resident[] {
  const clean = query.trim().toLocaleLowerCase("es");
  if (!clean) return [];
  return residents.filter((resident) => {
    const haystack = `${resident.name} ${resident.phone ?? ""} ${residentPlace(resident)}`.toLocaleLowerCase("es");
    return haystack.includes(clean);
  });
}
