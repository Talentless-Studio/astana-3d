# Notes

## Astana

The rest of this file is the log of almaty-3d as it was when this city left it (2026-12-28). It explains the engine and stays word for word: whatever it says about places is about Almaty.

- **Ground.** The plain falls a metre in a kilometre and the radar sees roofs, so the elevation of the city was mostly houses. `calm` in `builder/terrain.ts` smooths over half a kilometre. After a change there every landmark that brings its own ground has to be looked at again.
- **Data.** 50,464 buildings; 40 % have floors in OpenStreetMap (Almaty: 8 %), so the guess is asked less and is right more often. No cable cars, ski runs or metro: `rides.json` is empty and the page hides those lists by itself. The code for them stays, for the merges.
- **Banks.** `aged` in `web/src/street/block.ts` runs from 0 on the left bank to 1 in the old centre (y > 3500): it scales trees and how thick the green is.
- **Buran.** A weather of its own in `web/src/city/light.ts`: snow that flies sideways and air in which the next house is gone. From above the same density hides the whole city, so `City.light` thins it for the map (`veil`).
- **Less motion.** Almaty hid snow from everybody who has asked their system for less motion. Here it hangs still in the air: a blizzard without snow is only fog. Rain stays left out.
- **Eggs.** Notes hang in golden eggs with a blue belt (the egg of Samruk in the legend behind Baiterek), surprises in blue ones. In the code they are still `apples`, `#apples` hangs them over the map.
- **Texts.** 28 notes, 12 stops, 11 surprises, each claim with its page and the sentence. Weak ones, to look at first when somebody complains: `sea-with-salt` (one source), `fish-bridge` (sources differ on the number of petals), `long-rink` (only in winter), `warm-stop` (news of 2015), `which-chupa-chups` (its place is approximate). No native speaker has read the Kazakh yet.
- **Names.** Streets are renamed often here; the search takes former names from `old_name`. The main mosque appears under both its names.

## The log of almaty-3d

Working log: decisions, findings, traps. Newest at the bottom.

## 2026-12-27

- Source is the Geofabrik extract of Kazakhstan (230 MB), not Overpass: one file with a timestamp and an md5, the whole build is one command and does not depend on a public API. A pass over it in plain Node takes 7-10 s.
- The builder has no dependencies except earcut: own reader for .osm.pbf (`builder/pbf.ts`), own PNG decoder for Terrarium tiles.
- Trap: `this.p += this.varint()` reads `p` before `varint()` moves it.
- "In the city" means: the centre of the footprint is inside relation 2465058 (Almaty, admin_level 4). The city reaches further south and east than the bbox of the task, so the map is the union of the bbox and the city: 287,236 buildings against 284,294 ways + 260 relations in the bbox alone.
- A building relation and its own outer way are both tagged `building` in 66 cases; the way is dropped, so nothing is counted twice.
- Terrain: zoom 12 (28 m a pixel) resampled to 30 m. The radar data sees roofs and trees; flat ground is smoothed, slopes over 14 degrees are left alone.
- Heights: 5.4 % of the buildings carry a height or a floor count. The rest get the median floor count of tagged buildings of the same type and footprint size; blocks of flats look at the nearest tagged blocks first. Cross-check is in stats.json.
- Idea, not checked: GlobalBuildingAtlas (TUM, 2025) has LoD1 heights for the whole world; licence has to be read before touching it.

### Data for the browser

- `public/data`: `index.json` (tiles, counts, date), `ground.bin` (heights every 64 m, quarter metres), `land.bin` (parks, woods, water), three road files by importance, 306 building tiles of 2 km, `addresses.bin`, `landmarks/`. Everything is the `ALM1` container of `shared/container.ts`, columns of small integers with deltas, gzipped on disk so that the size does not depend on how a host is set up.
- `dropped.broken` in stats.json once said 296. Those were buildings outside the map, cut by the edge of the terrain rectangle. Now only broken outlines inside the map count: 2.
- Every street in the address index carries the nearest settlement or district: besides the avenue the map has 15 streets named after Abay. The place is shown only when names repeat or the street is outside the city.
- `npm run data` empties `public/data`, so it ends with the landmarks step.
- Elevation tiles of this area come from SRTM and GMTED2010 only, checked in the `x-amz-meta-x-imagery-sources` header of the tiles.

### Search

- Everything is folded to a Latin skeleton (`shared/address.ts`), then ranked in `web/src/search.ts`: match, size of the street, distance to the centre, minus half a point for villages.
- An avenue that lacks the number still comes before a village street that has it ("Достык 5", "Абая 5"): that is what people mean. "ул." in front of an avenue costs almost nothing, people write it in front of everything.
- Older spellings and titles are a short list in `fold` and `TITLES`. Add new ones there together with a line in `tests/address.test.ts`. The builder groups streets by the same rules, so after a change there run `npm run data`, otherwise stats.json does not say what is in the files (it said 4,923 streets for a while, there are 4,918).
- Only `old_name` is a former name. `alt_name`, `loc_name`, `short_name` and other spellings on the same street are in use today and are shown as another name: nobody in Almaty would say "formerly Arbat".
- What people call the landmarks (Medeo, the Zenkov cathedral, Kok-Tyube) is in `web/src/called.ts`.
- Parks, campuses, estates, markets and the airport are areas in OpenStreetMap, not buildings (`builder/grounds.ts`). An area is left out when a building inside it has the same name or when it is a district with house numbers. Everyday names that OpenStreetMap lacks ("Парк Горького") are a short list there. On the page such a place has a plate and a link, but nothing lights up.
- A number far from all the numbers of a street ("Саина 81", the map has 40 numbers there) leads to the street.
- Weak: the circus is not found, its building has no name in OpenStreetMap.

### The page

- One worker unpacks and builds, the main thread only uploads. `window.early` in `index.html` starts the first five downloads before the script has arrived.
- Every tile that arrives starts the next download (`City.pull`). It used to happen once per frame, and with a slow frame clock the city took 5 s instead of 1. While the address list is on its way, no new tiles start (`City.hold`): people come for their address.
- Geometry is dropped from memory after the upload (`handOver`), 86 MB of buffers became 23. A closure that mentions `data` keeps a whole tile alive, so values are taken out first.
- A lost graphics context means a reload: the state is in the address anyway.
- Houses with four corners are instances of ten vertices, all others are plain walls and roofs. Windows, snow, light and the chosen house are worked out in the shaders. The first vertex of a triangle carries the flat values (`WEBGL_provoking_vertex`); without the extension the index order changes.
- Parks, building shadows and street light are painted into two maps from above, one for the whole city and a sharp one around the camera (`Painter`). Ground, walls and trees read their light there, so there are no lights in the scene.
- The mesh of the ground is simplified (`detail`, the allowed error in metres), roads lie on the exact ground, so the mesh stands above them in places. With 1.5 m on a phone that is 5 % of the road points in the centre by more than a metre, and whole pieces of an avenue were missing. Now a road is moved towards the eye by a share of the way that depends on the height of the eye, and the stencil lets it draw only on pixels where the ground is what one sees, so it cannot shine through a house. Cable cars hang in the air and are drawn without both (`wireMaterial`). The factor for the far ridges stands twice, in `worker.ts` and in `glsl.ts`.
- Trees are one mesh, their vertex shader decides from the map where one stands. Parks are real, trees in yards and along streets are not.
- A pixel that is NaN becomes a black square, because the glow spreads it. It came from `pow(1.0 - v, 1.6)` with `v` slightly over 1 at an antialiased edge. Guard `pow`, `normalize` and divisions. The first step of the glow also throws away NaN and infinity, by their bits, since `isnan` may be optimised away.
- Without float render targets the picture is drawn in 8 bits; it is plainer but complete.
- A single tap waits 250 ms for a second one. A tap on a house smaller than a finger brings the camera closer instead of choosing it.
- Chrome has no Kazakh month names, so they are in `ui/text.ts`.
- Oldest browsers by the features used (not tried): Safari 16.4, Chrome 103, Firefox 114. Anything older gets a sentence instead of a picture.
- Around a landmark in a park the trees are cleared away in a circle. Medeu is too wide for that: trees come up to it and only its own outline is kept free. Its note says how high the rink lies, not how tall it is.
- The page shows a landmark from its front, turned from the south view by 45 degrees at most (`heading` in `builder/landmarks.ts`): the backs are often guesses, see landmarks/NOTES.md. The palace and Medeu have directions chosen by eye. `record.ts --find` takes the same direction. The plate of the cathedral says that 46.5 m was measured on photos, because Wikipedia prints 54 and 56 m.
- A landmark opened from a link is chosen before its model has arrived; the model asks when it comes (`chosen` in `city.ts`), otherwise it stays dark.
- A model may bring a piece of ground (slot `ground`: the slope at Medeu, the lawn of the museum). It is drawn as the snow around it, throws no shadow, goes dark with the city when the building is chosen, and is packed facing the sky whichever way its polygons were wound (Blender draws both sides, so a lawn turned upside down looks fine there).
- A building of ours (`Mark`) has its own height note and no "fix it in OpenStreetMap" link: its height does not come from there. The yurt has the word `yurt` in its link instead of an id.

### Measured

- `scripts/measure.ts` takes the fastest of eight series per view, because other programs share the graphics card. Mac Studio M5 Max, 27 December, with other jobs going on: 0.6 to 1.6 ms at 780 x 1688, 0.8 to 2.7 ms at 1170 x 2532, 1.2 to 3.3 ms at 2880 x 1800; up to 236 draw calls and 2.3 M triangles on a phone screen, 435 and 4.4 M on a laptop. The worst run of six said 6.6 ms for the whole city on the laptop, with another program on the card. The stencil for the roads costs nothing that can be measured.
- Behind a local HTTP/2 server with a line of 10 Mbit/s and 100 ms, processor slowed six times: first 3D picture after 1.7 s, all buildings after 7.9 s. With 30 Mbit/s and 80 ms: 0.9 and 4.0 s. With 4 Mbit/s and 150 ms: 3.5 and 14.9 s. An address typed right after the first picture at 10 Mbit/s: answer at 2.8 s, at the house at 5.8 s.
- The hosts serve many files at once only over HTTP/2. Over HTTP/1.1 the browser takes six at a time and the same line needs 10.5 s.
- No real phone has been measured.

### Films and pictures

- `#...` of a shared link plus a second is a key of a film: `scripts/record.ts`. `?shot=` puts the page into this mode (no interface, finer trees and shadows, all data loaded before the first frame); `scripts/record.ts` then draws frame by frame. At 1080 x 1920 with `--over 2` it makes 6 to 8 frames a second on a quiet Mac and 1.6 on a busy one.
- `scripts/record.ts house.mp4 --find "address"` asks the page itself (`scripts/answer.ts`): it chooses the answer like a visitor, reads the way of the camera from the link that the page writes, and takes the plate and the line about OpenStreetMap as pictures without a background. ffmpeg lays them over the film. The plate begins 190 pixels from the top, because TikTok and Instagram draw over the first 150.
- A film that shows the interface as well is made of two layers. The city: `?shot=` mode, every frame the mean of many pictures taken while a shutter is open (`readPixels`, averaged in linear light, each picture shifted by a part of a pixel), so a flight of 0.9 s has motion blur. The interface: the ordinary page at 540 x 960 with a transparent background (`Emulation.setDefaultBackgroundColorOverride`), typed into through `Input.insertText`, its transitions paused and set to the second of the frame (`document.getAnimations()`). The script belongs to the film that needed it, not to this repository; `Tab.send` in `scripts/tab.ts` is there for such things.
- The pictures in `docs/` are stills of the page.

## 2026-12-28: the streets

### What it is

- The task was to go beyond the interactive Saint Petersburg that Opus 5.6 had made for somebody else (walks, notes, weather, 7 MB, phones). That page was only looked at, none of its code is here.
- The map from above stays as it was. `outside.ts` flies down, loads `street/down.ts` (one chunk with everything for the streets) and hands the camera over. Around the walker the map is cut out (`inWindow` in `city/glsl.ts`) and blocks of `street/block.ts` take its place, so both levels never lie over each other.
- `builder/streets.ts` writes what somebody on foot sees into tiles of its own (`public/data/street`, 421 files, 4 MB for all, a walk loads one to four of them). Lines are exact to 10 cm, and a node that two ways share always survives the thinning, or crossings fall apart.
- `npm run data` empties `public/data`: landmarks and notes come after it. `node builder/build.ts --street` rewrites only the street tiles.

### A block

- OpenStreetMap knows the axis of a road and rarely more. A block is a set of distance fields (`raster.ts`): metres to the edge of the road, of the pavement, to the nearest wall. Kerbs, aryks, rows of trees, lamps and fences are level lines of these fields (`contour`), and the ground is drawn from the same fields, so they always agree.
- `near` = road edge, path edge, wall, green; `kind` = bare earth, pavers, water, flowers. `kind.b`: 128 whole ground, less = an aryk is cut out, more = open water, 191 at its edge.
- `solid` = metres to the next thing in the way, 64 steps a metre. Whatever can be bumped into goes into `hedges` (lines) or `stops` (circles). A model that is larger than a circle needs its own shape there: the pavilion of the metro once was a circle of 35 cm, and visitors came out of the metro inside of it.
- Everything random hangs on the place (`chance(x, y, n)`), never on a counter: a block that is built again looks the same, and two blocks agree at their border.
- Places of windows are worked out twice, by the house shader and by `layout.ts` for balconies and doors. Change both.
- `sights.ts` keeps trees out of the view of the landmarks and parked cars away from the places where visitors are put. Without it half of the tour looked at a trunk.
- Outside the city a street has no kerbs, aryks, lamps or parked cars: `country` = next to no houses along it, `high` = above 1250 m (`plan.ts`, both from the houses around the whole street, or it would change its mind in the middle). Before that couriers rode through an avenue of lamps at 2500 m.
- The ground of the map is a simplified mesh, in the mountains up to 14 m off. A block stands on the exact ground, so at the rim of the window one could look through between the two. Every node of a block knows how much higher the map draws the ground there (`meshOver`, fourth number of `aHeight`), and over the last 34 m before the rim the block climbs to it.
- Rivers (`channel.ts`): the city ones run in a trough of concrete with a sill every few metres, in the mountains between stones. A bridge is a place where the ground stays. Of 808 bridges over water 97 % lie within 0.4 m of a straight line between their ends. Real: course, drawn banks, ponds, bridges, the fall of the ground. Made up: depth, width where no banks are drawn, sills, slabs, boulders, how much water there is.
- A lake leans with its shores, 4 in 100 at most: the ground has one height every 64 m and falls to the north, level water left most ponds half empty. `intermittent=yes` is left out unless it has a name: Sayran is filled for the summer and let down for the winter, here it is always full.

### Trees

- In winter the spruces of the map are dark from afar and powdered from nearer than about 700 m: 300 m away from a walker the trees of the street end and those of the map begin, and both have to look like one forest.
- Six species, two shapes each, grown when the streets are loaded: branches by space colonization (`treegrow.ts`), twigs and leaves painted on the graphics card (`treesprays.ts`). Mirror, turn, width, size and tone make the rest of them. A species belongs to a place: poplars and elms along the avenues, oaks and birches in parks, spruces and birches in the mountains, apple trees in private gardens.
- Up to 37 m (phone 20) a tree has real branches, then it fades into a picture from 8 sides (`treefar.ts`). The pictures hold no colours, only what is wood, leaf, snow and slope, so seasons, sun and lamps need no new pictures. In a dense wood the ring gets smaller until the near trees fit into 210,000 triangles (phone 60,000).
- Near and far were matched in numbers: within 9 of 255 in four seasons at noon and in the evening. After a change to either look at 40 m again.
- A tree 3 km under the ground is drawn where no near one is, so that its shaders are ready before somebody lands.

### Skis

- Real, from OpenStreetMap: 22 runs with their names, their difficulty and which of them have lamps. Talgar, Aziada and Professor make 3.5 km and 890 m of height from the pass to the hotel. Made up: the poles along the edges, where the lamps stand, the tracks of the snow cat.
- A run lies in `land.bin` as class 5 (6 = with lamps), painted as so little water that no lake looks like it: the map had no channel left. Woods, lawns and city floor keep off it on both levels (`runAt` in `city/glsl.ts`).
- The tracks are written into `tint` without paint: sine and cosine of the way across a track of five metres. A saw tooth instead of the angle wobbled along the middle of the run, where its corner lies between two texels.
- `ski.ts` knows slope, snow and what stands in the way, nothing else. `tests/ski.test.ts` goes the whole way from the pass to the hotel on the real ground: a run that has a flat piece one cannot get over would fail there.
- Without snow the list of rides turns the season to winter first: nobody expects to be told that it is August.

### Light

- `light.ts` works out the sun over Almaty (UTC+5, one day for each season) and every colour from it, without a graphics card, so tests can ask it. The words `day` and `night` are only two of the hours. `climate.ts` goes from one state to the next.
- The snow line of the mountains is `uGrass.w`, in metres. In winter it lies below the city.
- It snows on the landmark models too (`marks.ts`): on whatever is flat, but not on ice, glass and gilding. Without it the red roof of the Academy stood alone in a white city. Terraces near the ground are trodden like the pavements around them.
- Two pictures of depth for the sun, a sharp one and a wide one, are drawn again only when the walker has moved or the sun has (`shadows.ts`). Moving cars and people have a shadow of their own on the ground instead.
- The edge of a shadow is an even tent over 5 x 5 texels from nine taps, 3 x 3 from four on a phone. Taps turned by noise from pixel to pixel drew hatches on snow.

### The first way down

- A program that is drawn with for the first time stops the graphics process until it is compiled: ANGLE over Metal does it at the first draw, Windows at the link. Forty of them made 4 s of standing pictures. Now (`warm.ts`): everything is compiled in parallel during the flight (`compileAsync`), and then every material is drawn once, one a picture, while the camera stands still above the place (`Thaw`). `street.settle()` has to be awaited before anything of the streets is drawn, on the stands too.
- three finds a program again by its text and its defines, for as long as one material that uses it is alive. A material that is made later with the same text costs nothing.
- Pointing at the button already loads the chunk (`outSoon`).
- `Thaw.end()` has to reach hidden meshes as well, and the shadows are drawn once more after it: whoever had to wait for a turn throws a shadow too.
- Whoever has not chosen a place comes down at Dostyk Avenue (`DOOR` in `main.ts`), with the hotel in front and the mountains behind it. A house that was found: at its door. The map from close by: where it is.

### Rain, snow, storms

- For a day the weather was only a sky, wet asphalt, umbrellas and a sound: `rain` and `flakes` were numbers that nobody drew. Now `city/fall.ts` does, over the map too.
- No drop is stored. The graphics card makes its place out of its number, in boxes of 6, 12 and 24 m that hang before the eye. How far everything has fallen starts again after 192 m, which every box at every pace divides (test), so it never jumps and never loses precision.
- In the street the drops stay where they are and the eye goes past them, up to 32 m/s; over the map they follow the camera, or every drag would be a hurricane.
- A lightning is two strokes and never more: three flashes within a second can be dangerous. Whoever has asked for less movement sees none and hears the thunder. It strikes mostly inside the picture, and the thunder comes after 2 to 6 s, quicker than in life.
- A shader that does not compile says nothing here, the thing is simply missing (`long` is a word that GLSL keeps for itself). `tests/shaders.test.ts` looks for such names.
- 0.1 to 0.4 ms at 780 x 1688, 0.3 to 0.6 ms at 2880 x 1800.

### Walking, driving, flying

- Legs do not know meshes, only `solid` and, at the landmarks, `feet.ts`: a floor and a wall found in the triangles of the model, from the ground up, no step higher than a knee.
- Somebody who comes out of the metro or lands anywhere looks to where the view is free (`clearest`). Somebody who has asked for a house looks at its plate.
- A place can be chosen in the list by somebody on skis, at the wheel or in the air. `go()` in `outside.ts` puts them on their feet first: blocks are built around whoever moves, and around the old mover the new street would never come.
- A button that was clicked keeps the focus, and every key goes to it. `keys.ts` takes it away again after a mouse or a finger, and leaves it to somebody who walks through the page with Tab.
- The plates of the map fade as soon as somebody goes down (`#ui[data-way]`) and come back when the streets are slow or lost.
- Streets that take longer than 7 s say so, and streets that cannot be loaded say that too and leave the visitor on the map. A block that fails is asked for again after 1.5 s, not at once.
- OpenStreetMap has gates across 318 streets with traffic, open in life. Those stand open here, and so do six in ten on service roads. A boom over a street is up.
- Traffic knows roads and numbers only and runs on the main thread (0.1 ms). Lanes and parked cars share the width of a road: `parkingOf` in `block.ts` says on which sides cars are parked, the lanes get what is left. Before that, a third of the drivers on small streets went through parked cars.
- A crossing of two avenues is several short edges in OpenStreetMap. Cars plan 45 m ahead and do not enter what they cannot leave.
- The cable cars run by the time of the page. With a passenger the whole rope runs at 10 to 17 m/s, so that the longest ride takes four and a half minutes, forward doubles the speed; in life it is a quarter of an hour. Near a station it slows down to the speed of a walk.
- The woods are cut under every rope: 8 m to each side in the blocks (`swathsOf` in `sights.ts`), 11 m among the trees of the map (`uRopes` in `glsl.ts`). OpenStreetMap has the forest and the rope, not the gap; without it spruces stood in the cabin.
- An eagle that takes off climbs steeply until it is 27 m up, above the poplars, and then it goes where somebody steers. Steering down ends the climb. At the first try it rose 3 m a second and flew through the crowns.
- Sound is synthesized (`sound.ts`): noise, filters, a few oscillators, a dombra by Karplus and Strong. It starts with a click only, browsers want it so.

### Notes and the tour

- `content/*.json`: texts in three languages, the page a claim comes from and the sentence that says it. `builder/notes.ts` turns latitude and longitude into metres and drops the quotes. Jokes have no page and are marked as such on the screen.
- A note that has been read opens again for somebody who walks up to it, not for somebody who flies, drives or skis by.
- On a phone the card of the tour lies at the bottom, in the way of the thumbs: while it is open nobody walks anyway.
- `content/stands.json` says where a visitor of the tour stands, beside the road and not on it (test). After a change of a model or of the rules for trees look at all twenty.
- Not seen by a native editor yet: all Kazakh texts of the notes and of the streets.

### Films in the streets

- A key with `walk` or `fly` is in the streets, its third number is the height of the eye (`shot.ts`). Every key loads its blocks before the film starts, the page draws at the time of the film: cars, people and cable cars go on from frame to frame and not with the clock of the computer.
- `docs/night.jpg` and `public/og.jpg` are pictures of the page.
- `public/og.jpg`, `og-en.jpg` and `og-kk.jpg` are the page itself, 800 x 420 at a density of 1.5: all apples over the map, then `app.rig.set({ x: 2500, y: -200, distance: 5600, heading: 178, tilt: 18 })`, no buttons, larger letters, other words in the plate. The number of what is hidden is in all three.

### Traps

- The browser keeps built files for hours. Addresses of data end with a version (`import.meta.env.DATA`, a hash of `public/data`, `vite.config.ts`): a new page with an old `rides.json` had no ski runs.
- The page sleeps when nothing moves, and the way down waits for pictures (`Thaw`): `moving` in `outside.ts` has to stay true while somebody waits above the street, or both wait for each other.
- `Geo.beam` in `landmarks/kit.py` wound its faces inwards. Blender draws both sides and says nothing, the browser lit them from the wrong side. Four models were built again.
- A block has local corners, its things have coordinates of the map.
- `gl.getShaderParameter` waits for the compiler. So does three with `debug.checkShaderErrors`.
- `requestAnimationFrame` does not run in a tab that another one covers; every test page needs a window of its own.
- Times on this Mac are worth something only when nobody renders on the graphics card: `ioreg -r -d 1 -c IOAccelerator | grep Utilization`.

### Known gaps

- Road bridges over other roads lie on the ground, two streams of cars cross on one level there.
- Trolleybus wires and underground passages are missing. Trams are not: the city closed them in 2015.
- Tiles far behind a walker are still drawn.
- Sayran is full in winter too. In life it is let down in October.
- Lakes may show a line of light one pixel high at the rim of the window.
- No real phone has been measured in the streets either.

### Measured in the streets

- Same Mac, 28 December, quiet, `scripts/measure.ts`: 0.5 to 1.4 ms at 780 x 1688, 0.9 to 2.0 ms at 1170 x 2532, 1.6 to 5.2 ms at 2880 x 1800, the most at the dam over Medeu (5.2 M triangles, 600 draw calls on a laptop, 2.8 M and 375 on a phone). First picture 1.08 MB, the map without the streets 7.4 MB, a walk in the centre 0.31 MB more, everything there is 11.5 MB.
- The main thread needs 3 ms for a picture of the street and 4 ms from the air; with the processor slowed six times (`Emulation.setCPUThrottlingRate`) 6 and 10 ms, and no task over 50 ms while somebody runs or flies across blocks: they are built in the worker. What a weak phone lacks first is its graphics card, there the page lowers its own resolution.

## 2026-12-28, the afternoon: what is hidden

### Easter eggs

- 114 things are hidden: 98 notes in apples (`content/notes.json`) and 16 surprises (`content/wonders.json`). `eggs.ts` holds one list of them for the map and for the streets. `found` stays in the browser. `shown` means that a guide has been there: it lasts until the page is closed and does not count as found.
- There are people who want to search and people who only want to look, so the sheet (`ui/hunt.ts`) begins with two large buttons. The third way hangs all of them over the map. Before that nobody could know that there was something to look for: on the first picture a riddle now changes every 7 seconds.
- A surprise is only there under its condition (`when`: a time of the day, a season). `show` is the best light to look at it. A guide sets that light and gives visitors their own back afterwards (`lit` in `main.ts`).
- `wonders.ts` says for each of them where it is, how one looks at it (`sight`), how near one has to come (`reach`) and where it begins when somebody comes (`wake`): they have to meet it, not to search a street of a kilometre. They go along lines of real coordinates (`trail.ts`) and around walls and people. The file is loaded when somebody is in the street, not before.
- `watch.ts` is the eye of the guide. It goes slowly around a thing and along with it, never through a wall, a tree or a roof, and farther away on a phone held upright (`wide`), or a tram does not fit.
- `content/looks.json` says from where one looks at every apple. `builder/looks.ts` proposes a place (free ground, nothing in between, a landmark or the mountains behind), a person corrects it. All 98 were looked at on both screens: in nine of them a wall or a roof that the script did not know pressed the eye against the apple. After a change to trees, walls or landmarks look at all of them again.
- The rink of Medeu counted as a building of 12 m, and the guide stood 12 m over the ice. `street.roof()` answers 0 on ice.
- The apples over the map (`city/pins.ts`) are signs, not things: 17 to 34 pixels however far away, the same by day and by night. A mountain hides them from the eye and from a finger. Both levels use one shape (`city/apple.ts`).
- "той" in the search calls the fireworks, and so does the last one that is found. Never more than two flashes a second, none for whoever has asked for less motion.
- Links: `#eggs` opens the sheet, `#apples` hangs all of them over the map, and `apples` at the end of an ordinary link keeps them there. The id of a hidden thing is a link too, `#yeti`: the guide goes there and waits, because whoever opens it has come for this one, and the arrows say that there are more. While a guide shows something the address bar has its link, so that a copied address or a reload means the same thing. A word that nobody knows does nothing.
- `yurt` is a word of both kinds. After coordinates it is the house on the map, alone it is the one who lives there.

### The way down, quicker

- From the button to the street it was 7 s, now it is 4.7 s, and 6.5 to 7.4 s for somebody who has never been here. The flight takes 0.68 of its usual time (`HASTE`). Shaders are drawn for the first time in its last 0.75 s (`SLOW`), where nothing moves fast enough to show it.
- The code of the streets comes as soon as the map is complete (`ahead`), unless the visitor saves data.
- Buttons answer long before the first picture is there, on a slow line for a second and more. Whoever pressed one of them then never arrived: the streets were built on ground that nobody knew. They wait for it now (`ready` in `outside.ts`), and a press before the program is there is kept and repeated (`eager` in `index.html`).
- `Rig.set` ended a flight without telling whoever waited for it. Every way out of a flight has to call `done`.
- A house, a park or the apples chosen on the map end a way down that has not arrived yet (`stay`). Before that a street that came late took somebody away from the house they had found in the meantime.

### A slow device

- It gets fewer pixels rather than fewer pictures (`pace.ts`). The first version waited for 50 pictures in a row, so the slower the device, the longer it took: up to 14 s of jerks after everything was there. Now it looks after a second at the latest, and the size of a step comes from the time that a picture took. Over a field of 225 made-up devices (`tests/pace.test.ts` has the same ones) the jerky time went from 6 to 8 s down to 1.5 to 2.
- Time is counted in beats of the screen: a picture of 17 ms is shown after 33. So a step may help and not be seen, and there is a second one before the pixels come back. The other way round a step may have been too long: then some pixels are given back on trial.
- Neither the average nor the one in the middle is a good measure. The first one counts the long pictures while a street is built, the second one does not see that every other picture is late. The average of the middle half does both.
- The map and the streets each have a size of their own. Nothing is measured on the way between them.
- What made it slow may be over: another program, the heat. So after 20 s of smooth pictures some pixels come back on trial, and if that was too early, after 40, 80, up to 300 s. Without it a page that was opened during a render stayed coarse until it was closed.
- A phone that saves its battery draws every second picture on purpose, and a slow processor does not care about pixels: if two steps have not helped, everything comes back, and after 30 s there is one more try.
- To see it work on a fast card: draw one more expensive triangle over the whole canvas after every picture. A loop in all shaders is no weak card, it makes the ground plan slow, which has the same size at every resolution.

### Data in the cache of the browser

- The addresses of data end with their version, so they could be kept for a year. But a page that was left open from an older release asks for its own version and gets the files of the new one, and a year of that would be a broken map. So a build has a file named after its version (`data/<8 hex>`, `vite.config.ts`), the server looks for it and allows a year only if it is there, else ten minutes.

### Less motion

- Look at the page with `prefers-reduced-motion` too, `Emulation.setEmulatedMedia` switches it on in a test. There are no flights then, the guide cuts from place to place, the riddle on the first picture stays the same. It had been missing there, because it hung on the camera that drifts.

### Safari in the iOS Simulator

- `xcrun simctl boot "iPhone 17"`, then `xcrun simctl openurl booted http://127.0.0.1:…`: WebGL 2 is there, so one sees whether everything works and how it looks. `safaridriver` asks for a password. A small server that adds a script to the page and lets it fetch commands from there does the same without one; `xcrun simctl io booted screenshot` makes the pictures.
- The simulator draws on the card of the Mac. It says nothing about the speed of a phone.

### Measured

- The same Mac in the afternoon, with heavy work of others on it: first picture 1.10 MB, the map with all of its code 7.56 MB, a walk in the centre 0.09 MB more (the code of the streets is there already), everything together 11.6 MB. Frame times as in the morning.
- A visitor on a phone with 10 Mbit/s and 100 ms and a processor four times slower: words after 0.5 s, the picture after 1.7 to 2.1 s, in the street 6 s after a button that was pressed at the first possible moment.
