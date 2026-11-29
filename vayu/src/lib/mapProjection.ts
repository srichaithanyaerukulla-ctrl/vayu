export const MAP_TILE_SIZE = 256;

export interface MapCoordinate { lat: number; lng: number }
export interface WorldPixel { x: number; y: number }

export function projectMapCoordinate(lat: number, lng: number, zoom: number): WorldPixel {
  const scale = MAP_TILE_SIZE * 2 ** zoom;
  const safeLat = Math.max(-85.05112878, Math.min(85.05112878, lat));
  const sin = Math.sin((safeLat * Math.PI) / 180);
  return {
    x: ((lng + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
}

export function unprojectMapPixel(x: number, y: number, zoom: number): MapCoordinate {
  const scale = MAP_TILE_SIZE * 2 ** zoom;
  const wrappedX = ((x % scale) + scale) % scale;
  const lng = (wrappedX / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
}
