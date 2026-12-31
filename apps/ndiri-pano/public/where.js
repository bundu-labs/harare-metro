// Turning a position into directions a person can follow.
// Pure functions: no network, no page. The browser, the server and the tests all use this file.

// --- Plus Codes (Open Location Code, https://github.com/google/open-location-code) ---
const DIGITS = "23456789CFGHJMPQRVWX";
const PAIR_STEPS = [20, 1, 0.05, 0.0025, 0.000125]; // degrees per digit, for each pair

/** The 10-digit Plus Code of a position: a square about 14 m wide. */
export function encodePlusCode(lat, lng) {
  // Whole steps of the smallest square, so rounding errors can't move a digit.
  let y = Math.floor(round((clamp(lat, -90, 90) + 90) / 0.000125));
  let x = Math.floor(round((wrapLng(lng) + 180) / 0.000125));
  y = Math.min(y, 180 * 8000 - 1);
  let code = "";
  for (let i = 0; i < 5; i++) {
    code = DIGITS[y % 20] + DIGITS[x % 20] + code;
    y = Math.floor(y / 20);
    x = Math.floor(x / 20);
  }
  return `${code.slice(0, 8)}+${code.slice(8)}`;
}

/** The middle of a full 10-digit Plus Code, or null if the text isn't one. */
export function decodePlusCode(text) {
  const code = String(text).trim().toUpperCase();
  if (!/^[2-9CFGHJMPQRVWX]{8}\+[2-9CFGHJMPQRVWX]{2}$/.test(code)) return null;
  const digits = code.replace("+", "");
  let lat = -90;
  let lng = -180;
  for (let i = 0; i < 5; i++) {
    lat += DIGITS.indexOf(digits[i * 2]) * PAIR_STEPS[i];
    lng += DIGITS.indexOf(digits[i * 2 + 1]) * PAIR_STEPS[i];
  }
  if (lat >= 90 || lng >= 180) return null;
  const half = PAIR_STEPS[4] / 2;
  return { lat: lat + half, lng: lng + half };
}

/** Reads what a person pasted: a full Plus Code, or "latitude, longitude". */
export function parsePosition(text) {
  const fromCode = decodePlusCode(text);
  if (fromCode) return fromCode;
  const m = String(text)
    .trim()
    .match(/^(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

// --- Distance and direction ---
const EARTH_M = 6371008.8;
const rad = (deg) => (deg * Math.PI) / 180;

/** Metres in a straight line between two positions. */
export function distance(a, b) {
  const s =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) *
      Math.cos(rad(b.lat)) *
      Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.sqrt(s));
}

/** Degrees clockwise from north, looking from a to b. */
export function bearing(a, b) {
  const dLng = rad(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(rad(b.lat));
  const x =
    Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) -
    Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

const POINTS = [
  "north",
  "north-east",
  "east",
  "south-east",
  "south",
  "south-west",
  "west",
  "north-west",
];
export const compass = (deg) => POINTS[Math.round(deg / 45) % 8];

/** Rounded the way people say it, because the position is never exact. */
export function sayDistance(m) {
  if (m < 1000) return `${Math.max(10, Math.round(m / 10) * 10)} m`;
  return `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`;
}

// --- Landmarks ---
// Some places on the open map help nobody find you, and may be somebody's house:
// "Home", "House 4", or a house number and a street ("3109 Retreat").
const NOT_A_LANDMARK =
  /^(my )?home$|^(house|flat|plot|stand|room)( no\.?)? ?\d|^\d+[a-z]?(\s|$)/i;

// The kinds of place that most people in an area already know.
const WELL_KNOWN =
  /\b(school|college|university|clinic|polyclinic|hospital|police|post office|church|mosque|temple|market|musika|shops?|shopping|mall|supermarket|stadium|station|hall|centre|center|total|engen|zuva|puma|choppies|ok|tm|pick n pay|chicken inn)\b/i;

export const isLandmark = (name) =>
  typeof name === "string" &&
  name.trim().length > 2 &&
  !NOT_A_LANDMARK.test(name.trim());

/** Adds distance and direction, nearest first, each name once. */
export function nearest(here, places, max = 6) {
  const seen = new Set();
  return places
    .filter((p) => isLandmark(p.name))
    .map((p) => ({ ...p, metres: distance(here, p), from: bearing(p, here) }))
    .sort((a, b) => a.metres - b.metres)
    .filter((p) => {
      const key = p.name.trim().toLowerCase();
      return seen.has(key) ? false : seen.add(key);
    })
    .slice(0, max);
}

/** The landmark to start from: a well-known one close by, or simply the nearest. */
export function bestLandmark(list) {
  if (!list.length) return null;
  const reach = Math.max(300, list[0].metres * 2);
  return (
    list.find((p) => WELL_KNOWN.test(p.name) && p.metres <= reach) ?? list[0]
  );
}

/** "150 m south-west of Glen View 1 High School" */
export function describe(p) {
  if (p.metres < 25) return `Right by ${p.name}`;
  return `${sayDistance(p.metres)} ${compass(p.from)} of ${p.name}`;
}

/** The message a person sends. Plain text, so it works by SMS as well. */
export function message({ here, main, others = [], look = "", phrase, link }) {
  const code = encodePlusCode(here.lat, here.lng);
  const lines = ["Ndiri pano. I'm here:"];
  if (main) lines.push(`${describe(main)}.`);
  if (others.length)
    lines.push(
      `Also near ${others.map((p) => `${p.name} (${sayDistance(p.metres)})`).join(" and ")}.`,
    );
  if (look.trim()) lines.push(`Look for: ${look.trim()}`);
  lines.push(`Plus Code: ${code}`);
  lines.push(link ?? mapsLink(here));
  if (phrase) lines.push(`For the driver: ${phrase}`);
  return lines.join("\n");
}

export const mapsLink = ({ lat, lng }) =>
  `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(5)},${lng.toFixed(5)}`;

/**
 * What leaves the phone: the position to about 100 m, never the exact spot.
 * It is enough to ask which places are nearby. The exact sums happen on the phone.
 */
export const coarse = ({ lat, lng }) => ({
  lat: Number(lat.toFixed(3)),
  lng: Number(lng.toFixed(3)),
});

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const wrapLng = (n) => ((((n + 180) % 360) + 360) % 360) - 180;
const round = (n) => Math.round(n * 1e6) / 1e6;
