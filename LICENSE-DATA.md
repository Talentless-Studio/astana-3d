# Licence of the data

The MIT licence covers the code. The files in `public/data` and `data` are data and have their own terms.

## Buildings, streets, addresses, water, parks, borders, shops, stops

© OpenStreetMap contributors. The data is available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/) (ODbL). It was cut out of the extract of Kazakhstan that [Geofabrik](https://download.geofabrik.de/asia/kazakhstan.html) publishes; its date is in `stats.json`.

The files here are a derived database, so they are under the ODbL too:

- if you show a map made from them, write "© OpenStreetMap contributors" with a link to [openstreetmap.org/copyright](https://www.openstreetmap.org/copyright);
- if you change the data and publish the result, publish the changed data under the ODbL.

A picture or a film of the map is a "produced work": it needs the credit, not the licence.

What was added to the OpenStreetMap data: estimated heights for buildings without a height or a number of floors (marked as estimates in the files), the height of the ground under each building and road, and a list of which house numbers belong to which street. The tiles for the streets (`public/data/street`) carry nothing but OpenStreetMap: crossings, traffic lights, stops, benches, shops with their names, steps, fences and the like. Everything the page adds in the streets, from windows to parked cars, is made up while it runs and is in no file.

## Ground

Elevation comes from the [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) on AWS, made by Mapzen ([Tilezen Joerd](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)). For this area they are built from SRTM and GMTED2010 terrain data courtesy of the U.S. Geological Survey. Here they were smoothed: see NOTES.md.

## Notes and the tour

The texts in `content/` and `public/data/notes.json` were written for this project and are under the MIT licence of the code. `content/` also keeps the sentence of the source that every claim rests on. These quotes belong to their authors, they are there to check the claim, and the page does not show them, it links to the source.

## Font

`web/fonts/overpass.woff2` is a subset of [Overpass](https://github.com/RedHatOfficial/Overpass) under the SIL Open Font License 1.1, see `web/fonts/OFL.txt`.
