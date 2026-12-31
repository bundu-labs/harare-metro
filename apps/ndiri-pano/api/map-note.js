// POST /api/map-note?how=live
// How the map went on someone's phone, as one word from this list. The word is all that
// is written down: no place, no address, nothing about the phone.
const WORDS = [
  "still",
  "still-failed",
  "live",
  "live-tiles",
  "live-error",
  "live-slow",
  "live-failed",
  "no-webgl",
  "blocked",
];

export function POST(request) {
  const how = new URL(request.url).searchParams.get("how");
  if (!WORDS.includes(how)) return new Response(null, { status: 400 });
  console.log(`map: ${how}`);
  return new Response(null, { status: 204 });
}
