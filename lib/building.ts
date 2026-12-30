import type { BuildingConfig, NamingStyle } from "@/lib/types";

export const DEFAULT_BUILDING: BuildingConfig = {
  name: "",
  address: "",
  conciergeCompany: "",
  portalNaming: "numeros",
  unitNaming: "letras",
  portalCount: 1,
  floorCount: 4,
  unitsPerFloor: 2,
  hasGarage: false,
  hasPortals: true,
};

export const BUILDING_TEXT_LIMITS = {
  name: 80,
  address: 160,
  conciergeCompany: 80,
} as const;

export function cleanBuildingText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

export const BUILDING_LIMITS = {
  portals: { min: 1, max: 20 },
  floors: { min: 1, max: 20 },
  units: { min: 1, max: 12 },
} as const;

export function namingLabel(index: number, style: NamingStyle): string {
  if (style === "letras") return String.fromCharCode(65 + index);
  return String(index + 1);
}

export function portalLabels(config: BuildingConfig): string[] {
  if (!config.hasPortals) return [];
  return Array.from({ length: config.portalCount }, (_, index) => {
    return `Portal ${namingLabel(index, config.portalNaming)}`;
  });
}

export function floorLabels(config: BuildingConfig): string[] {
  return Array.from({ length: config.floorCount }, (_, index) => `Planta ${index + 1}`);
}

export function unitLabels(config: BuildingConfig): string[] {
  return Array.from({ length: config.unitsPerFloor }, (_, index) => {
    return namingLabel(index, config.unitNaming);
  });
}

export function dwellingLabel(portal: string | null, floor: string, unit: string): string {
  return portal ? `${portal} · ${floor} · ${unit}` : `${floor} · ${unit}`;
}

export function buildingPlace(config: Pick<BuildingConfig, "name" | "address">): string | null {
  const name = config.name.trim();
  const address = config.address.trim();
  if (name && address) return `${name} · ${address}`;
  return name || address || null;
}

export function describeBuilding(config: BuildingConfig): string {
  const portals = portalLabels(config);
  const units = unitLabels(config);
  const portalText = !config.hasPortals
    ? "Sin portales"
    : portals.length === 1
      ? portals[0]
      : `${portals[0]} a ${portals[portals.length - 1]}`;
  const unitText =
    units.length === 1 ? units[0] : `${units[0]} a ${units[units.length - 1]}`;
  const garage = config.hasGarage ? "con garaje" : "sin garaje";
  return `${portalText} · ${config.floorCount} plantas · viviendas ${unitText} · ${garage}`;
}

export function clampCount(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function normalizeBuilding(input: Partial<BuildingConfig> | null | undefined): BuildingConfig {
  const portalNaming: NamingStyle = input?.portalNaming === "letras" ? "letras" : "numeros";
  const unitNaming: NamingStyle = input?.unitNaming === "numeros" ? "numeros" : "letras";
  return {
    name: cleanBuildingText(input?.name, BUILDING_TEXT_LIMITS.name),
    address: cleanBuildingText(input?.address, BUILDING_TEXT_LIMITS.address),
    conciergeCompany: cleanBuildingText(
      input?.conciergeCompany,
      BUILDING_TEXT_LIMITS.conciergeCompany,
    ),
    portalNaming,
    unitNaming,
    portalCount: clampCount(
      Number(input?.portalCount ?? DEFAULT_BUILDING.portalCount),
      BUILDING_LIMITS.portals.min,
      BUILDING_LIMITS.portals.max,
    ),
    floorCount: clampCount(
      Number(input?.floorCount ?? DEFAULT_BUILDING.floorCount),
      BUILDING_LIMITS.floors.min,
      BUILDING_LIMITS.floors.max,
    ),
    unitsPerFloor: clampCount(
      Number(input?.unitsPerFloor ?? DEFAULT_BUILDING.unitsPerFloor),
      BUILDING_LIMITS.units.min,
      BUILDING_LIMITS.units.max,
    ),
    hasGarage: input?.hasGarage === true,
    hasPortals: input?.hasPortals !== false,
  };
}
