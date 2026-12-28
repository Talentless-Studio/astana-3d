/**
 * For `record.ts --find`: what the page itself says about an address, as keys of a film and as two pictures to lay over it,
 * the address plate and the line about OpenStreetMap that has to be seen on everything that is published.
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openTab, type Tab, until } from './tab.ts';

export interface Answer {
  /** the way of the camera, see web/src/shot.ts */
  keys: string;
  /** the last picture of that way */
  still: string;
  plate: string | null;
  credit: string;
  /** where the two pictures are, for the caller to delete */
  folder: string;
}

interface Question {
  text: string;
  /** language of the plate, or "no" */
  plate: string;
  /** which of the answers, from 1 */
  pick: number;
  width: number;
  height: number;
  /** free pixels above the plate */
  top: number;
  port: number;
  page: string;
}

/** Runs in the page. Chooses an answer like a visitor and tells what the page shows. */
async function ask(text: string, pick: number, tongue: string) {
  const { ui, city } = (window as any).app;
  ui.speak(tongue);
  const hits = ui.actions.find(text);
  const name = (h: any) => [h.names[tongue], h.number, h.place && `(${h.place[tongue]})`, h.instead && `instead of ${h.instead}`].filter(Boolean).join(' ');
  const list = hits.map(name);
  const hit = hits[pick - 1];
  if (!hit) return { list, link: '' };
  history.replaceState(null, '', location.pathname);
  ui.actions.choose(hit);
  // the page flies there and then writes its link, the one that people share
  while (!location.hash || city.uniforms.uDuck.value % 1) await new Promise((r) => setTimeout(r, 100));
  const street = !hit.spot && !hit.mark && !hit.ground;
  if (street) ui.show(() => ({ names: hit.names, number: null, notes: [hit.former && ui.text.former(hit.former), hit.also && ui.text.also(hit.also), ui.text.streetHouses(hit.houses).split(',')[0]].filter(Boolean), link: null }));
  return { list, link: location.hash.slice(1) };
}

/** A picture with a transparent ground. It counts when the next one is the same: now and then the browser misplaces its tiles. */
async function look(tab: Tab, file: string): Promise<string> {
  let data = '';
  for (let i = 0; i < 12; i++) {
    const next = (await tab.send<{ data: string }>('Page.captureScreenshot', { format: 'png' })).data;
    if (next === data) break;
    data = next;
  }
  writeFileSync(file, Buffer.from(data, 'base64'));
  return file;
}

export async function answer(q: Question): Promise<Answer> {
  const tab = await openTab(q.port);
  try {
    // half of the size in CSS pixels: letters as large as on a phone
    await tab.size(q.width / 2, q.height / 2, 2);
    await tab.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: Math.max(Math.round(q.top / 2) - 12, 0) } });
    await tab.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    await tab.go(q.page);
    await until(tab, "window.app && app.ui.actions.find('абая')");
    const tongue = q.plate === 'no' ? 'ru' : q.plate;
    const { list, link } = await tab.run<{ list: string[]; link: string }>(`(${ask})(${JSON.stringify(q.text)}, ${q.pick}, '${tongue}')`);
    list.forEach((l, i) => console.log(`${i + 1 === q.pick ? '>' : ' '} ${i + 1}. ${l}`));
    if (!link) throw new Error(list.length ? `There is no answer number ${q.pick}` : `The map does not know "${q.text}"`);

    await tab.run(`{
      const s = document.createElement('style');
      s.textContent = \`* { transition: none !important; animation: none !important }
        html, body { background: none !important }
        #city, .bottom, #compass { visibility: hidden }
        #search, #found .row { display: none !important }
        .bottom .osm[href*="openstreetmap"] { visibility: visible; position: fixed; left: 18px; bottom: ${q.height > q.width ? 142 : 14}px; text-decoration: none; text-shadow: 0 0 10px rgb(var(--shade) / 0.9), 0 0 3px rgb(var(--shade)) }\`;
      document.head.append(s);
    }`);
    const folder = mkdtempSync(join(tmpdir(), 'astana-3d-'));
    const plate = q.plate === 'no' ? null : await look(tab, join(folder, 'plate.png'));
    await tab.run("document.querySelector('.top').style.display = 'none'");
    const credit = await look(tab, join(folder, 'credit.png'));

    // from above the district down to the house, then slowly around it
    const [lat, lon, distance, heading, tilt, ...rest] = link.split(',');
    const [d, h] = [Number(distance), Number(heading)];
    const far = [lat, lon, Math.min(Math.max(d * 9, 3000), 6000), (h + 12) % 360, 42];
    const near = [lat, lon, d, h, tilt, ...rest];
    const end = [lat, lon, Math.round(d * 0.84), (h + 348) % 360, tilt, ...rest];
    return { keys: `${far}@0;${near}@2.8;${end}@6.5`, still: near.join(), plate, credit, folder };
  } finally {
    await tab.close();
  }
}
