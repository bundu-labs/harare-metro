# Ndiri pano: directions by landmark

_Ndiri pano_ is Shona for "I'm here". Many streets in Zimbabwe have no name or
sign, so people send each other landmarks instead. This small web app takes a
spot and writes the directions: how far and which way from the landmarks people
know, a Plus Code for the exact place, and words for the driver in Shona,
Ndebele or English.

It is a sample from Harare Metro, a research project of the
[Bundu Foundation](https://www.bundu.org), and it runs on the public
[Nyuchi API](https://docs.nyuchi.com/api/).

## Run it

You need Node 22 or later. There is nothing to install and no key to get.

```sh
cd apps/ndiri-pano
npm run dev       # http://localhost:3000
npm test
npm run coverage  # asks the live API about 24 spots in Zimbabwe
```

An organisation with its own Nyuchi API key can set `NYUCHI_CLIENT_ID` and
`NYUCHI_CLIENT_SECRET` in the server's environment. Never put them in a file here.

## How it works

| File                  | What it does                                                                                                                                       |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `public/where.js`     | The sums: Plus Codes, distance, direction, and the words                                                                                           |
| `public/app.js`       | The page                                                                                                                                           |
| `public/still-map.js` | A still map on a plain canvas, for every browser: it reads the same map pieces and style                                                           |
| `public/live-map.js`  | The live map: the ripple, the landmark pins, and when to fall back to the drawing                                                                  |
| `public/share.js`     | The Share button: it passes on the page's address, never someone's spot                                                                            |
| `public/card-deck.js` | The pack of news cards: Mzizi's card deck, for a page without React                                                                                |
| `public/vendor/`      | MapLibre GL JS 5.24.2 (3-Clause BSD) and Mzizi's card deck stylesheet (Apache 2.0, registry commit `2240a88`), both unchanged, with their licences |
| `lib/nyuchi.js`       | The only file that calls the Nyuchi API                                                                                                            |
| `api/`                | Two small server functions, because the API does not take calls from other sites' pages                                                            |

It uses three things from Nyuchi: `GET /v1/places/nearby` for the landmarks,
`GET /v1/lingo/phrases` for the driver's words, and the Nyuchi Maps style for the
live map.

The page opens on a drawing, which needs no signal. A still map from one to four
map pieces takes its place, and then the live map, which is about 300 KB. On a phone
that is set to save data or is on a 2G connection, both wait for a tap. A browser that
can't draw the live map keeps the still one. If neither can load, the drawing stays.

The page sends one word on how the map went, such as `live` or `no-webgl`, to
`api/map-note.js`, which writes only that word to the server's log.

## Privacy

Only a position rounded to about 100 metres leaves the phone, and only to ask
which places are nearby. The sums on the exact spot are done on the phone. The
exact spot goes out when a person sends their message. The live map asks Nyuchi
Maps for the squares around the spot, each about a kilometre wide or more, so it
shows the area someone is looking at and not the spot itself. Spots someone keeps
stay on their phone. The news cards' pictures come from Mukoko News's picture server,
only when someone scrolls to them.

## How the directions were tested

- The Plus Codes match the ones the API holds for 14 real places in Glen View,
  and for known points in Nairobi and Kigali.
- In 500 made-up spots, following the spoken words from the landmark ends within
  40% of the spoken distance, plus 6 metres, of the real spot. "300 m north-east"
  is a rough pointer. The Plus Code is the exact one.
- `npm run coverage` asks the live API about 24 spots. On December 31, 2026, 16 had
  a landmark within 500 m, 5 had one further away, and Gokwe, Binga and Murewa had
  none.

Not tested yet: walking the directions on the ground, a phone's own location
button, and opening a kept spot with no signal.

## What it can't do

- Distances are in a straight line, not along the road.
- Landmarks come from OpenStreetMap, which people fill in by hand. Rural areas
  have few or none, and the app says so.
- The first direction uses the best-known kind of place nearby, such as a school
  or a clinic. The app can't tell which landmark local people really use, so the
  person chooses.

## Credits

Built with [Mzizi](https://mzizi.dev), the Bundu Foundation's open design system, and
the [Nyuchi API](https://docs.nyuchi.com/api/). The news cards link to
[Mukoko News](https://news.mukoko.com), and their pictures belong to the papers.
Landmarks © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
Plus Codes follow the [Open Location Code](https://github.com/google/open-location-code)
standard.
