import { normalizeLocation } from "./wine.js";

export const MAP_WIDTH = 1000;
export const MAP_HEIGHT = 500;

export function projectLocation(location) {
  const normalized = normalizeLocation(location);
  if (!normalized) return null;
  return {
    x: (normalized.longitude + 180) / 360 * MAP_WIDTH,
    y: (90 - normalized.latitude) / 180 * MAP_HEIGHT
  };
}

export function getMapViewBox(locations, zoom = 1) {
  const safeZoom = Math.min(8, Math.max(1, Number(zoom) || 1));
  const points = locations.map(projectLocation).filter(Boolean);
  if (!points.length) return { x: 0, y: 0, width: MAP_WIDTH, height: MAP_HEIGHT };
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const centerX = (Math.min(...xs) + Math.max(...xs)) / 2;
  const centerY = (Math.min(...ys) + Math.max(...ys)) / 2;
  let width = Math.max(180, Math.max(...xs) - Math.min(...xs) + 140);
  let height = Math.max(90, Math.max(...ys) - Math.min(...ys) + 100);
  if (width / height < 2) width = height * 2;
  else height = width / 2;
  const fitScale = Math.min(1, MAP_WIDTH / width, MAP_HEIGHT / height);
  width = Math.max(20, width * fitScale / safeZoom);
  height = width / 2;
  return {
    x: Math.max(0, Math.min(MAP_WIDTH - width, centerX - width / 2)),
    y: Math.max(0, Math.min(MAP_HEIGHT - height, centerY - height / 2)),
    width,
    height
  };
}
