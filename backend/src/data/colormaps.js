// Palettes de couleur par type de carte, façon échelles météo classiques.

export const COLORMAPS = {
  wind: {
    domain: [0, 60],
    unit: "kt",
    stops: ["#1a4d8f", "#2c8fbe", "#5fb4de", "#a8d8a8", "#f2e07a", "#e07b1f", "#c1392b"],
  },
  rain: {
    domain: [0, 100],
    unit: "mm/24h",
    stops: ["#f4f8f6", "#bfe0f0", "#2c8fbe", "#1f8f52", "#f2c572", "#e07b1f", "#c1392b"],
  },
  swell: {
    domain: [0, 6],
    unit: "m",
    stops: ["#f4f8f6", "#bfe0f0", "#2c8fbe", "#5a4fa0", "#7b3fa0"],
  },
  temperature: {
    domain: [-8, 8],
    unit: "°C",
    stops: ["#1a4d8f", "#2c8fbe", "#f4f8f6", "#f2c572", "#c1392b"],
  },
  storm: {
    domain: [0, 100],
    unit: "%",
    stops: ["#f4f8f6", "#f6c8b3", "#d1452c", "#7a2711"],
  },
  fire: {
    domain: [0, 100],
    unit: "%",
    stops: ["#f4f8f6", "#f2c572", "#e07b1f", "#7a2711"],
  },
  fog: {
    domain: [0, 100],
    unit: "%",
    stops: ["#f4f8f6", "#d9e3de", "#8fa69c", "#3a4a43"],
  },
  hail: {
    domain: [0, 100],
    unit: "%",
    stops: ["#f4f8f6", "#cbd9f2", "#4c5fa8", "#232c57"],
  },
};

export function getColormap(id) {
  return COLORMAPS[id] || COLORMAPS.rain;
}
