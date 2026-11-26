export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export const MAP_WIDTH = 460;
export const MAP_HEIGHT = 500;

const LON_MIN = 67.5;
const LON_MAX = 98.0;
const LAT_MIN = 6.5;
const LAT_MAX = 37.5;

const INDIA_BOUNDARY_COORDS: readonly (readonly [number, number])[] = [
  [37.0, 74.8],
  [36.8, 76.0],
  [35.5, 77.8],
  [34.5, 78.9],
  [33.0, 79.2],
  [32.3, 78.7],
  [31.2, 79.0],
  [30.1, 80.3],
  [28.9, 80.1],
  [27.8, 82.0],
  [27.4, 83.9],
  [26.8, 85.5],
  [26.4, 87.9],
  [27.1, 88.1],
  [28.0, 88.6],
  [27.3, 88.9],
  [26.8, 89.8],
  [26.9, 91.9],
  [27.8, 92.2],
  [29.2, 95.3],
  [28.2, 97.3],
  [27.1, 96.2],
  [26.0, 95.1],
  [24.8, 94.6],
  [23.8, 93.4],
  [22.1, 93.1],
  [22.9, 92.4],
  [24.2, 92.0],
  [25.1, 91.5],
  [25.2, 89.9],
  [26.1, 89.8],
  [26.2, 88.9],
  [25.3, 88.6],
  [24.1, 88.7],
  [22.6, 88.9],
  [21.6, 88.1],
  [21.5, 87.1],
  [20.4, 86.9],
  [19.3, 85.0],
  [17.7, 83.3],
  [16.5, 82.2],
  [15.8, 80.8],
  [14.5, 80.2],
  [13.1, 80.3],
  [11.5, 79.8],
  [10.3, 79.9],
  [9.2, 79.4],
  [8.1, 77.5],
  [8.9, 76.5],
  [10.5, 76.0],
  [12.9, 74.8],
  [15.4, 73.8],
  [17.5, 73.2],
  [19.1, 72.8],
  [20.9, 72.9],
  [21.7, 72.6],
  [21.0, 71.7],
  [20.8, 70.4],
  [22.3, 69.0],
  [22.9, 69.8],
  [23.5, 68.5],
  [24.0, 68.8],
  [24.6, 71.0],
  [26.0, 70.1],
  [26.9, 69.5],
  [28.0, 70.5],
  [29.9, 73.9],
  [31.6, 74.5],
  [32.7, 74.6],
  [33.9, 73.9],
  [34.7, 73.8],
  [35.8, 74.2],
];

export function projectLatLon(latitude: number, longitude: number): Point2D {
  const x = ((longitude - LON_MIN) / (LON_MAX - LON_MIN)) * MAP_WIDTH;
  const y = ((LAT_MAX - latitude) / (LAT_MAX - LAT_MIN)) * MAP_HEIGHT;
  return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
}

export function unprojectSvgPoint(
  x: number,
  y: number,
): { latitude: number; longitude: number } {
  const longitude = LON_MIN + (x / MAP_WIDTH) * (LON_MAX - LON_MIN);
  const latitude = LAT_MAX - (y / MAP_HEIGHT) * (LAT_MAX - LAT_MIN);
  return {
    latitude: Number(latitude.toFixed(4)),
    longitude: Number(longitude.toFixed(4)),
  };
}

function buildSvgPolygonPath(points: readonly Point2D[]): string {
  if (points.length === 0) return "";
  return (
    points
      .map((pt, idx) => `${idx === 0 ? "M" : "L"}${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(" ") + " Z"
  );
}

export const INDIA_OUTLINE_PATH = buildSvgPolygonPath(
  INDIA_BOUNDARY_COORDS.map(([lat, lon]) => projectLatLon(lat, lon)),
);

function clipPolygonHalfPlane(
  poly: readonly Point2D[],
  a: number,
  b: number,
  c: number,
): Point2D[] {
  const result: Point2D[] = [];
  for (let i = 0; i < poly.length; i += 1) {
    const curr = poly[i];
    const prev = poly[(i + poly.length - 1) % poly.length];
    if (!curr || !prev) continue;
    const dCurr = a * curr.x + b * curr.y - c;
    const dPrev = a * prev.x + b * prev.y - c;
    const currInside = dCurr <= 0;
    const prevInside = dPrev <= 0;

    if (currInside !== prevInside) {
      const denom = dPrev - dCurr;
      const t = Math.abs(denom) < 1e-9 ? 0.5 : dPrev / denom;
      result.push({
        x: prev.x + t * (curr.x - prev.x),
        y: prev.y + t * (curr.y - prev.y),
      });
    }
    if (currInside) {
      result.push(curr);
    }
  }
  return result;
}

export function buildVoronoiCellPaths(
  sites: readonly { readonly id: string; readonly point: Point2D }[],
): Record<string, string> {
  const canvasBox: readonly Point2D[] = [
    { x: 0, y: 0 },
    { x: MAP_WIDTH, y: 0 },
    { x: MAP_WIDTH, y: MAP_HEIGHT },
    { x: 0, y: MAP_HEIGHT },
  ];
  const paths: Record<string, string> = {};

  for (const site of sites) {
    let cell: Point2D[] = [...canvasBox];
    for (const other of sites) {
      if (other.id === site.id) continue;
      const a = 2 * (other.point.x - site.point.x);
      const b = 2 * (other.point.y - site.point.y);
      const c =
        other.point.x * other.point.x +
        other.point.y * other.point.y -
        (site.point.x * site.point.x + site.point.y * site.point.y);
      cell = clipPolygonHalfPlane(cell, a, b, c);
    }
    paths[site.id] = buildSvgPolygonPath(cell);
  }
  return paths;
}
