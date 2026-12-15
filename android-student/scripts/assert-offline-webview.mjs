import assert from 'node:assert/strict';
import { serializeSignedCookie } from 'better-call';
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
  async function command(method, params = {}) {
    const id = ++messageId;
    return new Promise((resolve, reject) => {
      const finish = event => {
        const payload = JSON.parse(event.data);
        if (payload.id !== id) return;
        clearTimeout(timer);
        channel.removeEventListener('message', finish);
        if (payload.error || payload.result?.exceptionDetails) reject(new Error('WebView command failed: ' + method));
        else resolve(payload.result);
      };
      const timer = setTimeout(() => {
        channel.removeEventListener('message', finish);
        reject(new Error('WebView evaluation timed out'));
      }, 5000);
      channel.addEventListener('message', finish);
      channel.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression) {
    return (await command('Runtime.evaluate', {
      expression, returnByValue: true, awaitPromise: true,
    }))?.result?.value;
  }
  async function waitFor(expression, message) {
    for (let attempt = 0; attempt < 30; attempt++) {
      if (await evaluate(expression)) return;
      await sleep(1000);
    }
    throw new Error(message + ': ' + await evaluate('location.href + " " + document.title'));
  }
  const origin = 'https://student.example.test';
  await waitFor('location.origin === "https://student.example.test" && location.pathname === "/login" && isSecureContext && !!document.querySelector("input[type=tel]") && document.documentElement.dir === "rtl"', 'Actual unauthenticated Dena login did not render');
  assert.equal(await evaluate('fetch("/api/access/me", { cache: "no-store" }).then(r => r.status)'), 401);
  assert.equal(await evaluate('fetch("/api/health/ready", { cache: "no-store" }).then(async r => r.ok && (await r.json()).status === "ready")'), true);
  assert.equal(await evaluate('fetch("/figma/dena-catalog/header-logo.svg").then(async r => r.ok && (r.headers.get("content-type") || "").includes("svg") && (await r.text()).includes("<svg"))'), true);

  const token = process.env.DENA_FIXTURE_SESSION_TOKEN;
  const secret = process.env.DENA_FIXTURE_AUTH_SECRET;
  assert.ok(token && secret, 'Missing disposable session material');
  const cookie = (await serializeSignedCookie('__Secure-better-auth.session_token', token, secret)).split(';')[0];
  const installed = await command('Network.setCookie', {
    name: '__Secure-better-auth.session_token', value: cookie.slice(cookie.indexOf('=') + 1),
    url: origin, secure: true, httpOnly: true, sameSite: 'Lax', path: '/',
  });
  assert.equal(installed?.success, true, 'Synthetic session could not be installed');
  await command('Page.navigate', { url: origin + '/student/courses' });
  await waitFor('location.pathname === "/student/courses" && isSecureContext && document.querySelector("#student-my-courses")?.textContent === "دوره‌های من" && document.documentElement.dir === "rtl"', 'Actual authenticated Dena courses did not render');
  assert.equal(await evaluate('fetch("/api/access/me", { cache: "no-store" }).then(async r => r.ok && (r.headers.get("cache-control") || "").includes("no-store") && (await r.json()).memberships.some(m => m.role === "student"))'), true);
  assert.equal(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1'), true, 'Unexpected horizontal viewport overflow');
  console.log('Android debug WebView verified real imported Caddy → Next → PostgreSQL: trusted TLS, login boundary, logo and authenticated RTL courses via synthetic fixture session (not SMS).');
} finally {
  socket?.close();
}
