import { nearby } from "../lib/nyuchi.js";

// GET /api/nearby?lat=-17.901&lng=30.942
export async function GET(request) {
  const q = new URL(request.url).searchParams;
  const lat = Number(q.get("lat") || NaN);
  const lng = Number(q.get("lng") || NaN);
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180))
    return problem(400, "lat and lng are needed");
  try {
    // Landmarks rarely move, so one answer serves everyone nearby for a day.
    return Response.json(await nearby({ lat, lng }), {
      headers: {
        "Cache-Control":
          "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
      },
    });
  } catch (error) {
    console.error("nearby failed:", error.message);
    return problem(502, "The list of places didn't answer");
  }
}

// RFC 9457, the error format the Nyuchi API uses too.
const problem = (status, title) =>
  new Response(JSON.stringify({ type: "about:blank", title, status }), {
    status,
    headers: {
      "Content-Type": "application/problem+json",
      "Cache-Control": "no-store",
    },
  });
