// Étendue géographique des cartes (façon sortie de modèle météo régional).
// x = longitude, y = -latitude (le sud, en bas, a un y plus grand).

export const LON_MIN = 40;
export const LON_MAX = 52;
export const LAT_MIN = -26; // sud
export const LAT_MAX = -12; // nord

export function lonTicks(step = 2) {
  const ticks = [];
  for (let lon = LON_MIN; lon <= LON_MAX; lon += step) ticks.push(lon);
  return ticks;
}

export function latTicks(step = 2) {
  const ticks = [];
  for (let lat = LAT_MIN; lat <= LAT_MAX; lat += step) ticks.push(lat);
  return ticks;
}
