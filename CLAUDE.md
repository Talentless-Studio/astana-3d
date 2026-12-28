# astana-3d

A 3D map of Astana in the browser, built from OpenStreetMap: the sister of `~/Projects/almaty-3d`, same engine, own city. What it does and all the numbers: README.md. Decisions and traps: NOTES.md (what is Astana's own comes first there).

The engine comes from the remote `upstream` (almaty-3d, its push address is switched off: nothing is ever pushed there from here). A fix of the engine that both cities need is made there first and merged here. For the sake of those merges the code keeps Almaty's words: an `apple` is an egg with a note.

Stack: TypeScript for the builder and the page (Node 24 runs it as it is, Vite bundles it), three.js with own shaders, Python only inside Blender. Chosen on 2026-12-26: everything has to run in a browser anyway, and one language on both sides shares the projection, the file format and the address matching.

## Commands

```
npm run dev          # http://127.0.0.1:5183
npm test             # also counts the README numbers again
npx tsc --noEmit
npm run build        # type check and dist/
npm run data         # download, public/data, data, stats.json, landmarks; 25 to 60 s with a warm cache
npm run landmarks    # after landmarks/out/*.glb changed
npm run notes        # after content/*.json changed
node builder/build.ts --street          # only the tiles of the streets, after a change in builder/streets.ts
node scripts/visit.ts --port 9222       # a whole visit by the buttons, phone and laptop, 1 to 2 min; before and after every release, --page takes the live address
node scripts/measure.ts --port 9222     # sizes and frame times; both need npm run preview and a browser with a debugging port, scripts/tab.ts
```

## Rules

- Not published yet. Planned: https://astana.talentless.studio/ on the studio's own server, shipped by the studio's deploy script; a push does not update it. The founder says yes to the version first.
- Built data (`public/data`, `data`, `stats.json`) is committed: a build needs no download. Never edit it by hand. After `npm run data` the numbers in the three READMEs, in `web/index.html` and in `web/heads.ts` have to follow, a test checks them.
- `shared/address.ts` works on both sides: after a change there run `npm run data` as well. `shared/street.ts` too: what the builder writes there is read by number on the page.
- Quote the city number (inside the boundary), never the whole map, and never round up.
- No runtime requests to other sites, no keys, no trackers. "© OpenStreetMap contributors" stays visible on the page.
- `shared/projection.ts` and `blender/import_astana.py` carry the same formulas; the test compares both with PROJ.
- Texts of the page are in `web/src/ui/text.ts`, always in Kazakh, Russian and English at once.
- The card of a link comes from the head of a page, so `/en/` and `/kk/` have pages of their own. Their heads are in `web/heads.ts`, the build makes both out of `web/index.html`, which is the Russian page of `/`. `npm run dev` has only `/`.
- `landmarks/` has its own NOTES.md and SOURCES.md. The page works without any of its models.
- After a change to a shader look at the city at night, by day, with smog and with a house chosen, on a phone-sized screen too. In the streets also in winter and in rain. One pixel that is not a number becomes a black square after the glow: guard `pow`, `normalize` and divisions.
- Streets (`web/src/street/`): `web/stand.html` shows one block, `web/stand-life.html` the models of cars, people and birds, both with `npm run dev`. Whatever stands in the way goes into `hedges` or `stops` of a block, or people walk through it. Two blocks have to agree at their border, so everything random hangs on the place (`chance`), never on a counter. `tests/street.test.ts` builds real blocks and looks for trees on roads, cars in houses and visitors in walls.
- Notes and the tour (`content/`): every fact and every story has the page it comes from and the sentence that says so; without a page it is a joke and says so on the screen. After a change to a model, to trees or to parking look at all twelve places of `content/stands.json`, and at the eggs from where the guide looks at them (`content/looks.json`).
- Surprises (`content/wonders.json`, `web/src/street/wonders.ts`): a riddle does not give its answer away, and whoever is shown is there at the time at which they are shown (tests). The id of a note or a surprise is its link (`#saiga`): do not change one that has been published. How many are hidden stands in the three READMEs, in `web/index.html`, in `web/heads.ts` and in the pictures of the links (`public/og.jpg`, `og-en.jpg`, `og-kk.jpg`).
- Look at a change with less motion asked for as well (`visit.ts --calm`): it is another page then. A new button gets a step in `scripts/visit.ts`.
- Code and comments in English.
