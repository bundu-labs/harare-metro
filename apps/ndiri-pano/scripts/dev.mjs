// node scripts/dev.mjs, then open http://localhost:3000. Nothing to install.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import * as nearby from "../api/nearby.js";
import * as phrases from "../api/phrases.js";
import * as mapNote from "../api/map-note.js";

const root = join(import.meta.dirname, "../public");
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
};
const routes = {
  "/api/nearby": nearby,
  "/api/phrases": phrases,
  "/api/map-note": mapNote,
};

export const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const route = routes[url.pathname];
  if (route?.[req.method]) {
    const answer = await route[req.method](
      new Request(url, { method: req.method }),
    );
    res.writeHead(answer.status, Object.fromEntries(answer.headers));
    return res.end(await answer.text());
  }
  let path = normalize(url.pathname === "/" ? "/index.html" : url.pathname);
  if (!extname(path)) path += ".html"; // /story is story.html, as on Vercel
  try {
    const body = await readFile(join(root, path));
    res.writeHead(200, {
      "Content-Type": types[extname(path)] ?? "text/plain",
    });
    res.end(body);
  } catch {
    res.writeHead(404).end("Not found");
  }
});

if (process.argv[1] === import.meta.filename)
  server.listen(3000, () => console.log("http://localhost:3000"));
