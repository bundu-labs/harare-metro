// The only file that talks to the Nyuchi API (https://docs.nyuchi.com/api/).
// It runs on the server, because the API doesn't yet answer web pages on other sites.
import { coarse, isLandmark } from "../public/where.js";

const API = "https://api.nyuchi.com";

async function get(path) {
  const headers = { Accept: "application/json" };
  // No key is needed. With real traffic, make a free one at https://platform.nyuchi.com
  // and set these two on the server. Never put them in a page.
  if (process.env.NYUCHI_CLIENT_ID && process.env.NYUCHI_CLIENT_SECRET) {
    headers["X-Client-Id"] = process.env.NYUCHI_CLIENT_ID;
    headers["X-Client-Secret"] = process.env.NYUCHI_CLIENT_SECRET;
  }
  const res = await fetch(API + path, {
    headers,
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) throw new Error(`The API answered ${res.status}`);
  return res.json();
}

/**
 * Places near a position: close by first, then a wider ring where the map is thin.
 * It stops at 6 km. "25 km east of the lodge" helps nobody find a gate.
 */
export async function nearby(position) {
  const { lat, lng } = coarse(position);
  let places = [];
  let radius = 0;
  for (radius of [1.5, 6]) {
    const body = await get(
      `/v1/places/nearby?lat=${lat}&lng=${lng}&radius_km=${radius}&limit=40`,
    );
    places = (body.data ?? [])
      .filter((p) => isLandmark(p.name) && p.geo?.coordinates?.length === 2)
      // Keep three fields of about twenty: a phone on a weak signal gets 2 KB, not 40.
      .map((p) => ({
        name: p.name.trim(),
        lat: p.geo.coordinates[1],
        lng: p.geo.coordinates[0],
      }));
    if (places.length >= 3) break;
  }
  return { radius, places };
}

/** "Take me here on the map." in Shona, Ndebele and English, from the open phrase list. */
export async function driverPhrases() {
  const body = await get("/v1/lingo/phrases?category=transport&limit=50");
  const phrase = (body.data ?? []).find((p) =>
    p.translations?.some(
      (t) => t.languageTag === "en" && t.text === "Take me here on the map.",
    ),
  );
  return ["sn", "nd", "en"].flatMap((languageTag) => {
    const found = phrase?.translations.find(
      (t) => t.languageTag === languageTag,
    );
    return found ? [{ languageTag, text: found.text }] : [];
  });
}
