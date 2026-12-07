// Registre des catégories de guidances, calqué sur le schéma manuscrit et
// le tableau du manuel de procédures (catégorie -> run -> modèle -> sortie).
// C'est la source unique utilisée par le frontend (cartes du Dashboard) et
// par le générateur d'images (quelles combinaisons run/modèle/échéance
// existent pour chaque catégorie).

export const CATEGORIES = [
  {
    id: "vent",
    label: "Vent",
    description: "SRC 700, 850",
    color: "#2E6FDB",
    badge: "PNG 5 jours",
    kind: "model_run",
    runs: ["Run00", "Run06", "Run12", "Run18"],
    models: ["IFS", "CMC", "AIGFS", "ICON", "GFS", "UKMO"],
    maxDay: 5,
    colormap: "wind",
    showBarbs: true,
  },
  {
    id: "pluies",
    label: "Pluies",
    description: "Analyse et suivi des précipitations",
    color: "#1F8F52",
    badge: "PNG 5 jours",
    kind: "type_model_run",
    types: ["Idem", "Probabilistes"],
    runs: ["Run00", "Run06", "Run12", "Run18"],
    models: ["GFS", "UKMO", "ARP", "AROME"],
    maxDay: 5,
    colormap: "rain",
    probabilityBands: [
      { label: "< 2", color: "#2C8FBE" },
      { label: "2 - 10", color: "#1F8F52" },
      { label: "10 - 20", color: "#F2C572" },
      { label: "20 - 50", color: "#E07B1F" },
      { label: "> 50", color: "#C1392B" },
    ],
  },
  {
    id: "houles",
    label: "Houles",
    description: "Analyse probabiliste",
    color: "#E07B1F",
    badge: "PNG 5 jours",
    kind: "model_run",
    runs: ["Run00", "Run06", "Run12", "Run18"],
    models: ["WW3", "WAM", "Probabiliste"],
    maxDay: 5,
    colormap: "swell",
    thresholds: [2, 4],
  },
  {
    id: "temperatures",
    label: "Températures",
    description: "Approche probabiliste",
    color: "#7B3FA0",
    badge: "PNG 5 jours",
    kind: "model_run",
    runs: ["Run00", "Run06", "Run12", "Run18"],
    models: ["GFS", "UKMO", "Probabiliste"],
    maxDay: 5,
    colormap: "temperature",
    anomalyThresholds: [2, 4],
  },
  {
    id: "satellites",
    label: "Satellites / Localhost AI / Guides",
    description: "Images satellites, mise à jour toutes les 6 heures",
    color: "#17A398",
    badge: "Mise à jour 6h",
    kind: "gallery",
    updateFrequencyHours: 6,
  },
  {
    id: "previsions_specifiques",
    label: "Prévisions spécifiques",
    description: "Orages, précipitations convectives, brouillards, feux, grêle",
    color: "#D1452C",
    badge: "PNG",
    kind: "items",
    items: [
      { id: "orages", label: "Orages", colormap: "storm" },
      { id: "cprat", label: "Précipitations convectives (CPRAT)", colormap: "rain" },
      { id: "feux", label: "Feux de brousse", colormap: "fire" },
      { id: "brouillards", label: "Brouillards", colormap: "fog" },
      { id: "grele", label: "Grêle", colormap: "hail" },
    ],
  },
];

export function getCategory(id) {
  return CATEGORIES.find((c) => c.id === id);
}
