import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

let socket;
try {
  let tab;
  for (let attempt = 0; attempt < 30 && !tab; attempt++) {
    const pages = await (await fetch('http://127.0.0.1:9222/json/list')).json();
    tab = pages.find(page => page.type === 'page' && page.url && page.url !== 'about:blank');
    if (!tab) await sleep(1000);
  }
  assert.ok(tab, 'WebView did not expose a page');
  socket = new WebSocket(tab.webSocketDebuggerUrl);
  const channel = socket;
  await new Promise((resolve, reject) => {
    channel.addEventListener('open', resolve, { once: true });
    channel.addEventListener('error', reject, { once: true });
  });
  let messageId = 0;
  async function evaluate(expression) {
    const id = ++messageId;
    return new Promise((resolve, reject) => {
      const finish = event => {
        const payload = JSON.parse(event.data);
        if (payload.id !== id) return;
        clearTimeout(timer);
        channel.removeEventListener('message', finish);
        if (payload.error || payload.result?.exceptionDetails) reject(new Error(JSON.stringify(payload)));
        else resolve(payload.result?.result?.value);
      };
      const timer = setTimeout(() => {
        channel.removeEventListener('message', finish);
        reject(new Error('WebView evaluation timed out'));
      }, 5000);
      channel.addEventListener('message', finish);
      channel.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true } }));
    });
  }
  async function waitFor(expression, message) {
    for (let attempt = 0; attempt < 30; attempt++) {
      if (await evaluate(expression)) return;
      await sleep(1000);
    }
    throw new Error(message + ': ' + await evaluate('location.href + " " + document.title'));
  }
  await waitFor('location.href === "https://student.example.test/student" && isSecureContext && document.body?.dataset.ping === "fixture-ok"', 'Trusted HTTPS login fixture and same-origin fetch did not render');
  await evaluate('document.querySelector("input").value = "09000000000"; document.querySelector("button").click(); true');
  await waitFor('location.href === "https://student.example.test/student/courses" && document.querySelector("h1")?.textContent === "Student course fixture"', 'Same-origin form POST did not render course fixture');
  console.log('Android WebView: TLS, same-origin fetch and synthetic student form/route verified');
} finally {
  socket?.close();
}
