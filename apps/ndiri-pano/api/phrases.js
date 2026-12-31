import { driverPhrases } from "../lib/nyuchi.js";

// GET /api/phrases
export async function GET() {
  try {
    return Response.json(await driverPhrases(), {
      headers: {
        "Cache-Control":
          "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000",
      },
    });
  } catch (error) {
    console.error("phrases failed:", error.message);
    return Response.json([], {
      status: 502,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
