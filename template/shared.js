// ===== Shared data + helpers for both views =====

const CONFIG = Object.assign({
  title: "Our Team Map",
  subtitle: "Our team across the Philippines",
  clientSubtitle: "Client view — results across the Philippines",
  adminPassword: "change-me",
  adminPasswordSha256: "",
  supabaseUrl: "",
  supabaseKey: ""
}, window.TEAM_MAP_CONFIG || {});

// ===== Administrative regions of the Philippines (18) =====
// `short` is the hub city drawn as a label on the map; `lat`/`lng` are
// that city's coordinates and double as the default pin position.
const REGIONS = [
  { name: "Ilocos Region (Region I)", short: "San Fernando", lat: 16.6159, lng: 120.3209 },
  { name: "Cordillera Administrative Region (CAR)", short: "Baguio", lat: 16.4023, lng: 120.5960 },
  { name: "Cagayan Valley (Region II)", short: "Tuguegarao", lat: 17.6132, lng: 121.7270 },
  { name: "Central Luzon (Region III)", short: "San Fernando, Pampanga", lat: 15.0333, lng: 120.6833 },
  { name: "National Capital Region (NCR)", short: "Manila", lat: 14.5995, lng: 120.9842 },
  { name: "CALABARZON (Region IV-A)", short: "Calamba", lat: 14.2117, lng: 121.1653 },
  { name: "MIMAROPA Region", short: "Calapan", lat: 13.4117, lng: 121.1803 },
  { name: "Bicol Region (Region V)", short: "Legazpi", lat: 13.1391, lng: 123.7438 },
  { name: "Western Visayas (Region VI)", short: "Iloilo City", lat: 10.7202, lng: 122.5621 },
  { name: "Negros Island Region (NIR)", short: "Bacolod", lat: 10.6407, lng: 122.9689 },
  { name: "Central Visayas (Region VII)", short: "Cebu City", lat: 10.3157, lng: 123.8854 },
  { name: "Eastern Visayas (Region VIII)", short: "Tacloban", lat: 11.2444, lng: 125.0040 },
  { name: "Zamboanga Peninsula (Region IX)", short: "Zamboanga City", lat: 6.9214, lng: 122.0790 },
  { name: "Northern Mindanao (Region X)", short: "Cagayan de Oro", lat: 8.4542, lng: 124.6319 },
  { name: "Davao Region (Region XI)", short: "Davao City", lat: 7.1907, lng: 125.4553 },
  { name: "SOCCSKSARGEN (Region XII)", short: "Koronadal", lat: 6.5031, lng: 124.8469 },
  { name: "Caraga (Region XIII)", short: "Butuan", lat: 8.9475, lng: 125.5406 },
  { name: "Bangsamoro (BARMM)", short: "Cotabato City", lat: 7.2047, lng: 124.2310 }
];

const DEFAULT_REGION = "National Capital Region (NCR)";
const REGIONS_GEOJSON = "philippines-regions.json";
const MAP_CENTER = [12.5, 122.0];
const MAP_ZOOM = 6;

const COLORS = ["#ef4444", "#3b82f6", "#10b981", "#8b5cf6", "#f59e0b", "#ec4899", "#06b6d4", "#84cc16"];

const PASTEL_PALETTE = [
  "#fde2e2", "#dde7f5", "#e1f0d5", "#fcefcf", "#ece1f4",
  "#fde7d3", "#d6ecea", "#f7e3ec", "#e3eaf5", "#eef3d8",
  "#f4e1cf", "#dcecf3", "#f1e1e7", "#e7f1da", "#f8e8d8"
];

function pastelFor(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return PASTEL_PALETTE[h % PASTEL_PALETTE.length];
}

// Region names as written into the database. Older rows (or rows typed by
// hand) may use a bare region name or number — map those onto a canonical
// entry so the pin, the label and the dropdown all agree.
const REGION_ALIASES = (() => {
  const m = {};
  for (const r of REGIONS) {
    m[r.name.toLowerCase()] = r.name;
    const bare = r.name.replace(/\s*\([^)]*\)\s*$/, "").trim();
    if (bare) m[bare.toLowerCase()] = r.name;
    const paren = (r.name.match(/\(([^)]*)\)\s*$/) || [])[1];
    if (paren) m[paren.toLowerCase()] = r.name;
    m[r.short.toLowerCase()] = r.name;
  }
  return m;
})();

function normalizeRegion(name) {
  if (!name) return "";
  return REGION_ALIASES[String(name).trim().toLowerCase()] || name;
}

// GeoJSON feature -> display name used everywhere else
function featureName(feat) {
  const raw = (feat && feat.properties && (feat.properties.name || feat.properties.adm1_en)) || "";
  return normalizeRegion(raw);
}

function regionByName(name) {
  const n = normalizeRegion(name);
  return REGIONS.find(r => r.name === n) || null;
}

function escapeHtml(str) {
  return String(str == null ? "" : str).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
}
function escapeAttr(str) { return escapeHtml(str); }

function cryptoRandomId() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return "id-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

// Apply the configured branding to whichever page is loaded
function applyBranding(subtitleKey) {
  document.title = CONFIG.title + (subtitleKey === "clientSubtitle" ? " — Client View" : "");
  const h1 = document.querySelector(".brand h1");
  if (h1) h1.textContent = CONFIG.title;
  const p = document.querySelector(".brand p");
  if (p) p.textContent = CONFIG[subtitleKey] || "";
}
