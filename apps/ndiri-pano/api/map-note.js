// POST /api/map-note?how=live
// How the map went on someone's phone, as one word from this list. The word is all that
// is written down: no place, no address, nothing about the phone. When the site's own
// rules stopped something, the rule and the host it was from are written down too.
const WORDS = [
  "still",
  "still-failed",
  "live-start",
  "live",
  "live-tiles",
  "live-error",
  "live-slow",
  "live-failed",
  "no-webgl",
  "blocked",
];
const PLAIN = /^[a-z0-9.-]{1,60}$/;

export function POST(request) {
  const q = new URL(request.url).searchParams;
  const how = q.get("how");
  if (!WORDS.includes(how)) return new Response(null, { status: 400 });
  const more = how === "blocked" ? [q.get("rule"), q.get("host")] : [];
  console.log("map:", how, ...more.filter((word) => PLAIN.test(word ?? "")));
  return new Response(null, { status: 204 });
}
