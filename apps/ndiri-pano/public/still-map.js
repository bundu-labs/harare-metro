// A still map: the same Nyuchi Maps pieces and style, drawn on a plain canvas.
// It comes up first, and stays where a browser can't draw the live map.
import { compass, sayDistance } from "./where.js";

export const MAPS = "https://maps.nyuchi.com/v1";
const CREDIT =
  '<a href="https://maps.nyuchi.com">Nyuchi Maps</a> | <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>';
const TOP_ZOOM = 14; // the closest pieces there are; nearer views stretch them

/** Your spot, with its ripple. */
export function youHere() {
  const you = document.createElement("span");
  you.className = "here";
  you.setAttribute("role", "img");
  you.append(...[1, 2, 3].map(() => document.createElement("i")));
  return you;
}

/** A landmark's pin. In the example it is only a picture, so it has no number. */
export function pinFor(place, i, { main, example }, pick) {
  const pin = document.createElement(example ? "span" : "button");
  pin.className = place === main ? "pin main" : "pin";
  const face = document.createElement("b");
  face.textContent = example ? "" : i + 1;
  pin.append(face);
  pin.setAttribute(
    "aria-label",
    `${place.name}, ${sayDistance(place.metres)} to the ${compass(place.from + 180)}`,
  );
  if (example) pin.setAttribute("role", "img");
  else {
    pin.type = "button";
    pin.setAttribute("aria-pressed", String(place === main));
    pin.addEventListener("click", () => pick(place));
  }
  return pin;
}

// --- Reading a piece of the map (Mapbox Vector Tile 2.1) ---

/** Calls `on(field, value)` for each field: a number, or bytes for the rest. */
function fields(bytes, on) {
  let at = 0;
  const varint = () => {
    let n = 0;
    let shift = 1;
    let b;
    do {
      b = bytes[at++];
      n += (b & 127) * shift;
      shift *= 128;
    } while (b > 127);
    return n;
  };
  while (at < bytes.length) {
    const key = varint();
    const kind = key & 7;
    if (kind === 0) on(key >> 3, varint());
    else {
      const size = kind === 2 ? varint() : kind === 1 ? 8 : 4;
      on(key >> 3, bytes.subarray(at, (at += size)));
    }
  }
}
const numbers = (bytes) => {
  const list = [];
  let n = 0;
  let shift = 1;
  for (const b of bytes) {
    n += (b & 127) * shift;
    shift *= 128;
    if (b < 128) {
      list.push(n);
      n = 0;
      shift = 1;
    }
  }
  return list;
};
const words = new TextDecoder();
const view = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const readValue = (bytes) => {
  let value;
  fields(bytes, (field, v) => {
    if (field === 1) value = words.decode(v);
    else if (field === 2) value = view(v).getFloat32(0, true);
    else if (field === 3) value = view(v).getFloat64(0, true);
    else if (field === 6) value = v % 2 ? -(v + 1) / 2 : v / 2;
    else value = field === 7 ? v === 1 : v;
  });
  return value;
};
const TYPES = ["Unknown", "Point", "LineString", "Polygon"];

/** Turns a piece into { layer: [{ type, tags, lines }] }, with points from 0 to 1. */
export function readTile(bytes) {
  const layers = {};
  fields(bytes, (field, layer) => {
    if (field !== 3) return;
    let name = "";
    let extent = 4096;
    const keys = [];
    const values = [];
    const raw = [];
    fields(layer, (f, v) => {
      if (f === 1) name = words.decode(v);
      else if (f === 2) raw.push(v);
      else if (f === 3) keys.push(words.decode(v));
      else if (f === 4) values.push(readValue(v));
      else if (f === 5) extent = v;
    });
    layers[name] = raw.map((bytes) => {
      const shape = { type: "Unknown", tags: {}, lines: [] };
      fields(bytes, (f, v) => {
        if (f === 2)
          numbers(v).forEach((n, i, all) => {
            if (i % 2) shape.tags[keys[all[i - 1]]] = values[n];
          });
        else if (f === 3) shape.type = TYPES[v];
        else if (f === 4) shape.lines = readShape(numbers(v), extent);
      });
      return shape;
    });
  });
  return layers;
}
function readShape(steps, extent) {
  const lines = [];
  const step = (n) => (n % 2 ? -(n + 1) / 2 : n / 2);
  let x = 0;
  let y = 0;
  for (let i = 0; i < steps.length;) {
    const what = steps[i] & 7;
    let count = steps[i++] >> 3;
    if (what === 7) {
      const line = lines.at(-1);
      line.push(line[0]);
      continue;
    }
    for (; count > 0; count--) {
      x += step(steps[i++]);
      y += step(steps[i++]);
      if (what === 1) lines.push([]);
      lines.at(-1).push([x / extent, y / extent]);
    }
  }
  return lines;
}

// --- Reading the style, as far as shapes and lines need it ---

const COMPARE = {
  "==": (a, b) => a === b,
  "!=": (a, b) => a !== b,
  ">": (a, b) => a > b,
  ">=": (a, b) => a >= b,
  "<": (a, b) => a < b,
  "<=": (a, b) => a <= b,
};
/** Works out one value of the style for a shape at a zoom. */
export function work(rule, shape, zoom) {
  if (typeof rule?.[0] !== "string" || !Array.isArray(rule)) return rule;
  const [op, ...rest] = rule;
  const go = (r) => work(r, shape, zoom);
  // Older filters name a tag where newer ones say ["get", tag].
  const tag = (r) =>
    typeof r !== "string" ? go(r) : r === "$type" ? shape.type : shape.tags[r];
  if (op in COMPARE) return COMPARE[op](tag(rest[0]), go(rest[1]));
  switch (op) {
    case "literal":
      return rest[0];
    case "zoom":
      return zoom;
    case "get":
      return shape.tags[rest[0]];
    case "has":
      return rest[0] in shape.tags;
    case "!has":
      return !(rest[0] in shape.tags);
    case "!":
      return !go(rest[0]);
    case "all":
      return rest.every(go);
    case "any":
      return rest.some(go);
    case "in":
      return Array.isArray(rest[0])
        ? go(rest[1]).includes(go(rest[0]))
        : rest.slice(1).includes(tag(rest[0]));
    case "case": {
      let i = 0;
      while (i < rest.length - 1 && !go(rest[i])) i += 2;
      return go(i < rest.length - 1 ? rest[i + 1] : rest.at(-1));
    }
    case "match": {
      const it = go(rest[0]);
      for (let i = 1; i < rest.length - 1; i += 2)
        if ([rest[i]].flat().includes(it)) return go(rest[i + 1]);
      return go(rest.at(-1));
    }
    case "step": {
      const at = go(rest[0]);
      let answer = rest[1];
      for (let i = 2; i < rest.length && at >= rest[i]; i += 2)
        answer = rest[i + 1];
      return go(answer);
    }
    case "interpolate": {
      const at = go(rest[1]);
      const stops = rest.slice(2);
      let i = 0;
      while (i + 2 < stops.length && at >= stops[i + 2]) i += 2;
      const [from, low, to, high] = stops.slice(i, i + 4);
      if (at <= from || to === undefined || typeof low !== "number")
        return go(low);
      const base = rest[0][1] ?? 1;
      const part =
        base === 1
          ? (at - from) / (to - from)
          : (base ** (at - from) - 1) / (base ** (to - from) - 1);
      return low + (high - low) * part;
    }
    default:
      return undefined;
  }
}

// --- Drawing ---

const across = (lng) => lng / 360 + 0.5;
const down = (lat) =>
  0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI);

/** The zoom and middle that show the spot and its landmarks in a box. */
export function frameFor(points, width, height) {
  const xs = points.map((p) => across(p.lng));
  const ys = points.map((p) => down(p.lat));
  const wide = Math.max(...xs) - Math.min(...xs);
  const tall = Math.max(...ys) - Math.min(...ys);
  const size = Math.min(
    512 * 2 ** 16,
    (width - 101) / (wide || 1e-9),
    (height - 101) / (tall || 1e-9),
  );
  return {
    size, // how many pixels the whole world would be
    left: ((Math.max(...xs) + Math.min(...xs)) / 2) * size - width / 2,
    top: ((Math.max(...ys) + Math.min(...ys)) / 2) * size - height / 2,
  };
}

const kept = new Map();
const get = (url, read) => {
  if (!kept.has(url))
    kept.set(
      url,
      fetch(url).then((res) => {
        if (!res.ok) throw new Error(`The map answered ${res.status}`);
        return res.status === 204 ? null : read(res);
      }),
    );
  const answer = kept.get(url);
  answer.catch(() => kept.delete(url)); // so that a second try can work
  return answer;
};

function paint(canvas, style, pieces, zoom) {
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const ctx = canvas.getContext("2d");
  ctx.scale(ratio, ratio);
  ctx.lineJoin = "round";
  const each = (layer, on) => {
    for (const piece of pieces) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(piece.x, piece.y, piece.size, piece.size);
      ctx.clip();
      for (const shape of piece.layers[layer["source-layer"]] ?? [])
        if (!layer.filter || work(layer.filter, shape, zoom)) on(shape, piece);
      ctx.restore();
    }
  };
  const trace = (shape, piece) => {
    ctx.beginPath();
    for (const line of shape.lines)
      line.forEach(([x, y], i) =>
        ctx[i ? "lineTo" : "moveTo"](
          piece.x + x * piece.size,
          piece.y + y * piece.size,
        ),
      );
  };
  for (const layer of style.layers) {
    if (zoom < (layer.minzoom ?? 0) || zoom >= (layer.maxzoom ?? 99)) continue;
    const of = (name, shape, other) =>
      work(layer.paint?.[name], shape, zoom) ?? other;
    if (layer.type === "background") {
      ctx.fillStyle = of("background-color", null, "transparent");
      ctx.fillRect(0, 0, width, height);
    } else if (layer.type === "fill")
      each(layer, (shape, piece) => {
        if (shape.type !== "Polygon") return;
        ctx.globalAlpha = of("fill-opacity", shape, 1);
        ctx.fillStyle = of("fill-color", shape, "transparent");
        trace(shape, piece);
        ctx.fill("evenodd");
      });
    else if (layer.type === "line")
      each(layer, (shape, piece) => {
        const line = of("line-width", shape, 1);
        const gap = of("line-gap-width", shape, 0);
        if (line <= 0) return;
        ctx.globalAlpha = of("line-opacity", shape, 1);
        ctx.strokeStyle = of("line-color", shape, "transparent");
        ctx.lineWidth = gap ? gap + line * 2 : line;
        ctx.setLineDash(of("line-dasharray", shape, []).map((n) => n * line));
        trace(shape, piece);
        ctx.stroke();
      });
  }
  names(ctx, style, pieces, width, height);
}

/** Street names along their longest straight part, where they fit. */
function names(ctx, style, pieces, width, height) {
  const look = style.layers.find((l) => l.id === "roads_labels_minor")?.paint;
  const best = new Map();
  for (const { layers, x, y, size } of pieces)
    for (const { tags, lines } of layers.roads ?? [])
      for (const line of tags.name ? lines : [])
        for (let i = 1; i < line.length; i++) {
          const [ax, ay] = line[i - 1].map((n, k) => n * size + (k ? y : x));
          const [bx, by] = line[i].map((n, k) => n * size + (k ? y : x));
          const mid = [(ax + bx) / 2, (ay + by) / 2];
          const long = Math.hypot(bx - ax, by - ay);
          if (mid[0] < 0 || mid[1] < 0 || mid[0] > width || mid[1] > height)
            continue;
          if (long > (best.get(tags.name)?.long ?? 0))
            best.set(tags.name, {
              long,
              mid,
              turn: Math.atan((by - ay) / (bx - ax || 1e-9)),
            });
        }
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
  ctx.font = "14px 'Noto Sans', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 3;
  ctx.fillStyle = work(look?.["text-color"]) ?? "#55514b";
  ctx.strokeStyle = work(look?.["text-halo-color"]) ?? "#ffffff";
  const taken = [];
  for (const [name, { long, mid, turn }] of [...best].sort(
    (a, b) => b[1].long - a[1].long,
  )) {
    const wide = ctx.measureText(name).width;
    const near = (o) =>
      Math.hypot(o.mid[0] - mid[0], o.mid[1] - mid[1]) < (o.wide + wide) / 2;
    if (wide > long || taken.some(near)) continue;
    taken.push({ mid, wide });
    ctx.save();
    ctx.translate(...mid);
    ctx.rotate(turn);
    ctx.strokeText(name, 0, 0);
    ctx.fillText(name, 0, 0);
    ctx.restore();
  }
}

/** Draws the map, the spot and its pins in `box`. Fails if a piece can't be had. */
export async function drawStill(box, spot, { dark, pick }) {
  const width = box.clientWidth;
  const height = box.clientHeight;
  const { size, left, top } = frameFor(
    [spot.here, ...spot.landmarks],
    width,
    height,
  );
  const zoom = Math.log2(size / 512);
  const level = Math.max(0, Math.min(TOP_ZOOM, Math.floor(zoom)));
  const side = size / 2 ** level;
  const wanted = [];
  for (let x = Math.floor(left / side); x * side < left + width; x++)
    for (let y = Math.floor(top / side); y * side < top + height; y++)
      wanted.push([x, y]);
  const [style, ...pieces] = await Promise.all([
    get(`${MAPS}/styles/${dark ? "dark" : "light"}.json`, (r) => r.json()),
    ...wanted.map(async ([x, y]) => ({
      x: x * side - left,
      y: y * side - top,
      size: side,
      layers:
        (await get(`${MAPS}/tiles/${level}/${x}/${y}.mvt`, async (r) =>
          readTile(new Uint8Array(await r.arrayBuffer())),
        )) ?? {},
    })),
  ]);

  const canvas = document.createElement("canvas");
  const credit = document.createElement("p");
  credit.className = "credit";
  credit.innerHTML = CREDIT;
  const put = (element, { lng, lat }) => {
    element.style.left = `${across(lng) * size - left}px`;
    element.style.top = `${down(lat) * size - top}px`;
    return element;
  };
  const way = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  way.setAttribute("viewBox", `0 0 ${width} ${height}`);
  if (spot.main) {
    const line = document.createElementNS(way.namespaceURI, "line");
    line.setAttribute("class", "path");
    [spot.main, spot.here].forEach((p, i) => {
      line.setAttribute(`x${i + 1}`, across(p.lng) * size - left);
      line.setAttribute(`y${i + 1}`, down(p.lat) * size - top);
    });
    way.append(line);
  }
  const you = put(youHere(), spot.here);
  you.setAttribute(
    "aria-label",
    spot.example ? "The gate in the example" : "Your spot",
  );
  box.replaceChildren(
    canvas,
    way,
    you,
    ...spot.landmarks.map((p, i) => put(pinFor(p, i, spot, pick), p)),
    credit,
  );
  paint(canvas, style, pieces, zoom);
}
