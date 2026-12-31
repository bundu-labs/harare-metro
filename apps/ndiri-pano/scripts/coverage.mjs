// How well does the open map cover a place? Asks the live API about 24 spots in
// Zimbabwe and prints what a person there would be told. Run it again later to compare.
import { nearby } from "../lib/nyuchi.js";
import { bestLandmark, describe, nearest } from "../public/where.js";

const SPOTS = [
  ["Harare: city centre", -17.829, 31.052],
  ["Harare: Mbare", -17.859, 31.036],
  ["Harare: Glen View", -17.9027, 30.9426],
  ["Harare: Budiriro", -17.889, 30.934],
  ["Harare: Kuwadzana", -17.829, 30.915],
  ["Harare: Dzivarasekwa", -17.803, 30.931],
  ["Harare: Mabvuku", -17.84, 31.1935],
  ["Harare: Hatcliffe", -17.688, 31.114],
  ["Harare: Borrowdale", -17.757, 31.093],
  ["Harare: Hopley", -17.943, 31.022],
  ["Epworth", -17.89, 31.147],
  ["Caledonia", -17.823, 31.238],
  ["Chitungwiza: Seke", -18.013, 31.076],
  ["Bulawayo: city centre", -20.15, 28.583],
  ["Bulawayo: Nkulumane", -20.181, 28.509],
  ["Bulawayo: Cowdray Park", -20.0765, 28.4853],
  ["Mutare: Sakubva", -18.99, 32.644],
  ["Gweru: Mkoba", -19.456, 29.767],
  ["Masvingo", -20.074, 30.832],
  ["Beitbridge", -22.21, 30.0],
  ["Victoria Falls: Chinotimba", -17.931, 25.836],
  ["Gokwe", -18.217, 28.933],
  ["Binga", -17.62, 27.34],
  ["Murewa", -17.643, 31.784],
];

let near = 0;
let failed = 0;
for (const [name, lat, lng] of SPOTS) {
  try {
    const here = { lat, lng };
    const { places, radius } = await nearby(here);
    const list = nearest(here, places, 40);
    const close = list.filter((p) => p.metres <= 1000).length;
    const main = bestLandmark(list);
    if (list[0]?.metres <= 500) near++;
    console.log(
      `${name.padEnd(28)} ${String(close).padStart(2)} within 1 km | ring ${radius} km | ${main ? describe(main) : "nothing within 6 km"}`,
    );
  } catch (error) {
    failed++;
    console.log(`${name.padEnd(28)} no answer: ${error.message}`);
  }
}
console.log(
  `\nA landmark within 500 m at ${near} of ${SPOTS.length} spots. No answer at ${failed}. ${new Date().toISOString()}`,
);
