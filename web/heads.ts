/**
 * /en/ and /kk/ are index.html with another head. Whoever draws the card of a link reads the head and runs nothing,
 * so every language needs an address of its own. index.html is the page of / and stays Russian, the build
 * writes the other two out of it (vite.config.ts). Their pictures are public/og-en.jpg and public/og-kk.jpg.
 */
import { TEXT } from './src/ui/text.ts';

export const SITE = 'https://astana.talentless.studio/';

export const HEADS = {
  en: {
    title: 'Astana in 3D: find a house and step outside',
    description: 'All of Astana, Kazakhstan, in 3D in your browser: 50,464 buildings and streets you can walk. Find a house by its address, step outside, raise a blizzard and look for 39 easter eggs. Built from OpenStreetMap data.',
    /** og:description, the small print of the card */
    card: 'Type an address and the camera flies to that house. Then walk, drive or take off as an eagle and look for the easter eggs, there are 39. 50,464 buildings from OpenStreetMap data.',
  },
  // the title that the page gives itself and sentences of README.kk.md, word for word (tests/heads.test.ts)
  kk: {
    title: 'Астана 3D-де: үйіңді тап',
    description: 'Бүкіл Астана 1:1 масштабта, браузердің ішінде: қала аумағындағы 50 464 ғимарат, көшелер және айналасындағы дала. Бәрі OpenStreetMap дерегінен жиналған. Қалада 39 құпия жасырылған.',
    card: 'Үйіңді жоғарыдан тауып, есігінің алдына түсесің де, қаланы аралап кетесің. Рөлге отыруға немесе бүркіт болып ұшуға да болады. Қалада 39 құпия жасырылған.',
  },
};
export type Abroad = keyof typeof HEADS;
export const ABROAD = Object.keys(HEADS) as Abroad[];

/** The built index.html for another language. Something that is not where it was stops the build: nobody looks at these two pages every day. */
export function translate(html: string, tongue: Abroad): string {
  const { title, description, card } = HEADS[tongue];
  const text = TEXT[tongue];
  const address = `${SITE}${tongue}/`;
  const swap = (what: string | RegExp, by: (...found: string[]) => string) => {
    const next = html.replaceAll(what, by);
    if (next === html) throw new Error(`/${tongue}/: index.html has nothing to replace for ${what}`);
    html = next;
  };
  swap(/(?<=<html )lang="ru"/g, () => `lang="${tongue}" data-root="../"`);
  swap(/(?<=<title>)[^<]+/g, () => title);
  swap(/(?<=<meta name="description" content=")[^"]+/g, () => description);
  swap(/(?<=<link rel="canonical" href=")[^"]+/g, () => address);
  swap(/(?<=<meta property="og:title" content=")[^"]+/g, () => title);
  swap(/(?<=<meta property="og:description" content=")[^"]+/g, () => card);
  swap(/(?<=<meta property="og:url" content=")[^"]+/g, () => address);
  swap(/(?<=<meta property="og:image" content=")[^"]+/g, () => `${SITE}og-${tongue}.jpg`);
  // the words that stand there until the program has come
  swap(/(data-t="(\w+)"[^>]*>)[^<]+/g, (_, tag, key) => tag + text[key as 'ask']);
  swap(/(?<=placeholder=")[^"]+/g, () => text.hint);
  // the program, the files that set out before it and the icon lie one floor up
  for (const name of ['./assets/', './data/', './icon.svg']) swap(name, () => `.${name}`);
  const lost = html.match(/(?:src|href)="(?!https:|#|\.\.\/)[^"]*"|["']\.\/[^"']*/);
  if (lost) throw new Error(`/${tongue}/ would look for ${lost[0]} in its own folder`);
  return html;
}
