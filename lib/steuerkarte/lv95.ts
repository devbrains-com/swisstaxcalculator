/**
 * WGS84 (latitude, longitude in degrees) -> Swiss LV95 coordinates (east, north in metres).
 * Approximate formulas of swisstopo, accurate to about one metre.
 */
export const wgs84ToLv95 = (latitude: number, longitude: number): [number, number] => {
  const phi = (latitude * 3600 - 169028.66) / 10000;
  const lambda = (longitude * 3600 - 26782.5) / 10000;
  const east =
    2600072.37 +
    211455.93 * lambda -
    10938.51 * lambda * phi -
    0.36 * lambda * phi * phi -
    44.54 * lambda * lambda * lambda;
  const north =
    1200147.07 +
    308807.95 * phi +
    3745.25 * lambda * lambda +
    76.63 * phi * phi -
    194.56 * lambda * lambda * phi +
    119.79 * phi * phi * phi;
  return [east, north];
};
