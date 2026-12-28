# astana-3d

![A street in Astana in a blizzard](docs/buran.jpg)

All of Astana on a scale of 1:1, in a browser: 50,464 buildings inside the city limits, their streets and the steppe around them, built from OpenStreetMap. Find your house from above, step out to its door, then walk on, drive, or fly over the roofs as an eagle. Raise a blizzard. 39 easter eggs are hidden on the way.

The address will be https://astana.talentless.studio/

[Қазақша](README.kk.md) · [Русский](README.ru.md)

It grew out of [almaty-3d](https://github.com/Talentless-Studio/almaty-3d), and the engine is the same.

## What it does

From above:

![Astana at night from above: the axis of the left bank with Khan Shatyr, Baiterek and Ak Orda](docs/night.jpg)

- Finds a house by its address in Kazakh, Russian or English, without a server. Former street names work too.
- Finds parks, campuses, housing estates and markets by name.
- Tap a house to see its address and its height.
- One button brings the smog of the heating season, the same button calls the wind of the steppe.

In the streets:

- Step outside anywhere: at the house you have found, or wherever the map is right now. Houses carry their real numbers, shops their real names.
- The two banks differ: young thin trees and wide roads on the left one, grown trees in the old centre on the right one.
- Fountains, bus stops, playgrounds, the Ishim. Cars keep to their lanes and stop at red lights and for you.
- A tour of 12 places, from Khan Shatyr to the old square. It goes on by itself.
- Take off and you are an eagle. Get behind the wheel.
- Any hour of the day with the sun where it stands over Astana then, four seasons, rain, snow, thunder, fog and buran, the blizzard in which the next house is gone.
- The sound of all this is computed in the browser too: there are no recordings.
- The photo button signs the picture with the address.

Every view has a link: `#51.1283,71.42,3600,104,14,t14,winter,buran` is a camera over the left bank in a blizzard.

Eleven landmarks have models of their own, made from photos and plans: Baiterek, Khan Shatyr, Ak Orda, the Palace of Peace and Reconciliation, the Hazret Sultan mosque, the main mosque of the city, Nur Alem, Abu Dhabi Plaza, Triumph of Astana, the Astana Opera and the Kazakh Eli monument. A black yurt stands at the edge of the botanical garden. It is not in OpenStreetMap.

It works on a phone: the left thumb walks, the right one looks. There are no API keys, no trackers and no requests to other sites. The map with every building is about 2.8 MB; everything there is, all the streets included, is 4.7 MB.

## Easter eggs

![Golden and blue eggs hang over Astana](docs/eggs.jpg)

39 easter eggs are hidden in the city. 28 golden eggs with a blue belt, after the egg that the bird Samruk lays in the legend behind Baiterek, hang where their stories belong: inside is a story or a fact with a link to where it comes from, or a tall tale that says it is one. Another 11 surprises walk, fly and swim about on their own, each at its own hour.

All of it is behind the button "Easter eggs", and then it is up to you:

- Search. The compass points at the nearest eggs, riddles lead to the surprises, and what you have found is counted.
- Just look. The page takes you to all 39, with pause, back and next. Step out wherever you like and walk on.
- Hang all of them over the map. Press an egg and you are there. Surprises live in the blue ones.

A link with `#eggs` opens the list at once, `#apples` hangs the eggs over the city: the name is from Almaty, where they are apples. Every one of the 39 has a link of its own too, `#saiga` leads to a saiga that is late for work.

## The numbers

OpenStreetMap as of 25 December 2026.

| | City of Astana | Whole map |
|---|---:|---:|
| Buildings | 50,464 | 54,636 |
| with a height in OpenStreetMap | 202 | 202 |
| with a number of floors | 20,058 | 21,129 |
| with an estimated height | 30,204 | 33,305 |
| Streets and roads, km | 2,184.9 | 2,313 |
| Service roads and driveways, km | 2,380.6 | 2,439 |

"City" is what lies inside the administrative boundary, "whole map" adds the villages around it. A building counts once, even if it is drawn in several parts. The search knows 30,930 addresses, 1,413 named buildings and 631 parks, campuses, housing estates and markets. Along the streets of the whole map stand 5,144 marked crossings, 864 traffic lights, 1,110 bus stops, 696 benches and 3,692 shops, cafes and other places.

`npm run data` writes these numbers to [stats.json](stats.json). `npm test` counts them again in the files that the browser loads and compares them with this page.

## Where the heights come from

OpenStreetMap knows the height or the number of floors of 20,260 buildings in the city out of 50,464. For the rest the height is a guess. In this order:

1. the `height` tag;
2. `building:levels`: 3 m a floor, 1 m on top for the plinth and the parapet;
3. the median number of floors among buildings of the same type and a similar footprint that do have the tag. Blocks of flats look at the five nearest tagged blocks within 400 m first, because a micro-district was usually built in one go.

To see how good the guess is, the rule was asked about 21,287 buildings whose floors are known. It was right for 16,886, within one floor for 18,741, and off by 0.76 floors on average.

The page tells for every house which of the three it was. The landmarks were measured on photos and plans, see [landmarks/SOURCES.md](landmarks/SOURCES.md). If your house is wrong, add `building:levels` in OpenStreetMap: the map will have it after the next rebuild.

## What is real and what is made up

Real, from OpenStreetMap: outlines of houses, roads and their lanes, pavements and crossings, traffic lights, stops, fences and gates where somebody has drawn them, the river, lakes, fountains, parks, playgrounds, names of shops, house numbers. The ground comes from open elevation data, smoothed: in a flat city its errors are larger than its hills.

Made up, by rules that try to look like Astana: the walls, windows and balconies of nearly every house, the pitched roofs of small houses, most of the trees, street lamps, the depth of the river, wires, parked cars, traffic, people, birds, who is at home, the smog and the blizzard. The rules know what a panel block, a private house and a new tower look like. They do not know your balcony.

Every story and every fact links to where it comes from, and [content/notes.json](content/notes.json) keeps the sentence that says so.

## Run it

Node 24 or newer.

```
npm install
npm run dev        # http://127.0.0.1:5183
npm run build      # dist/, for any static web server
npm test
```

## Build the data again

```
npm run data
```

This downloads the Geofabrik extract of Kazakhstan (230 MB) and the elevation tiles into `.cache/`, once, and writes `public/data` for the browser, `data` for Blender and `stats.json`. Delete `.cache/osm` to get a fresh extract. What to cut out is set in [builder/config.ts](builder/config.ts). The notes and the tour are plain JSON in [content/](content). After a change there `npm run notes` is enough.

How to make another city, how to film a flight and how the engine works is written in the [README of almaty-3d](https://github.com/Talentless-Studio/almaty-3d#readme). `blender/import_astana.py` brings this city into Blender 5.2, its docstring says how.

## Licence

Code: [MIT](LICENSE). Map data: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. Elevation: Mapzen Terrain Tiles, from SRTM and GMTED2010 courtesy of the U.S. Geological Survey. Details in [LICENSE-DATA.md](LICENSE-DATA.md).

Made by [Talentless Studio](https://talentless.studio/en/) in Almaty, together with Claude.
