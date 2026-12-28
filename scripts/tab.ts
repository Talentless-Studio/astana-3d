/**
 * A tab in a Chromium browser that was started with a debugging port, for example
 *   "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --remote-debugging-port=9222 --user-data-dir=/tmp/astana-chrome
 */
export interface Tab {
  size(width: number, height: number, density: number): Promise<void>;
  go(url: string): Promise<void>;
  /** runs an expression in the page and waits for its promise */
  run<T>(expression: string): Promise<T>;
  /** any other command of the Chrome DevTools protocol */
  send<T = Record<string, unknown>>(method: string, params?: object): Promise<T>;
  close(): Promise<void>;
}

interface Answer {
  id?: number;
  error?: { message: string };
  result?: { result?: { value?: unknown }; exceptionDetails?: { text: string; exception?: { description?: string } } };
}

async function connect(address: string) {
  const socket = new WebSocket(address);
  await new Promise((done, fail) => {
    socket.onopen = done;
    socket.onerror = fail;
  });
  const waiting = new Map<number, (a: Answer) => void>();
  socket.onmessage = (e) => {
    const answer = JSON.parse(String(e.data)) as Answer;
    if (answer.id) waiting.get(answer.id)?.(answer);
  };
  let count = 0;
  const send = async (method: string, params: object = {}): Promise<Answer> => {
    const number = ++count;
    const answer = await new Promise<Answer>((done) => {
      waiting.set(number, done);
      socket.send(JSON.stringify({ id: number, method, params }));
    });
    waiting.delete(number);
    if (answer.error) throw new Error(`${method}: ${answer.error.message}`);
    return answer;
  };
  return { send, close: () => socket.close() };
}

/** `apart`: in a window of its own. A tab behind another one draws no pictures, so several at once need that. */
export async function openTab(port: number, apart = false): Promise<Tab> {
  const base = `http://127.0.0.1:${port}`;
  const ask = async <T>(path: string, method = 'GET') => {
    const answer = await fetch(base + path, { method }).catch(() => {
      throw new Error(`No browser answers on port ${port}. Start one with --remote-debugging-port=${port}, see scripts/tab.ts`);
    });
    return (await answer.json()) as T;
  };
  let id: string;
  if (apart) {
    const browser = await connect((await ask<{ webSocketDebuggerUrl: string }>('/json/version')).webSocketDebuggerUrl);
    id = ((await browser.send('Target.createTarget', { url: 'about:blank', newWindow: true })).result as { targetId: string }).targetId;
    browser.close();
  } else id = (await ask<{ id: string }>('/json/new?about:blank', 'PUT')).id;
  const { send, close } = await connect(`ws://127.0.0.1:${port}/devtools/page/${id}`);
  await send('Page.enable');
  return {
    async size(width, height, density) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: density, mobile: width < 700, screenWidth: width, screenHeight: height });
      await send('Emulation.setTouchEmulationEnabled', { enabled: width < 700, maxTouchPoints: 5 });
    },
    async go(url) {
      await send('Page.navigate', { url });
    },
    async run<T>(expression: string) {
      const { result } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      const bad = result?.exceptionDetails;
      if (bad) throw new Error(bad.exception?.description ?? bad.text);
      return result?.result?.value as T;
    },
    async send<T>(method: string, params = {}) {
      return (await send(method, params)).result as T;
    },
    async close() {
      await fetch(`${base}/json/close/${id}`);
      close();
    },
  };
}

/** Asks again until the page says yes. */
export async function until(tab: Tab, expression: string, seconds = 60): Promise<void> {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; ) {
    if (await tab.run<boolean>(`!!(${expression})`).catch(() => false)) return;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Waited ${seconds} s for: ${expression}`);
}
