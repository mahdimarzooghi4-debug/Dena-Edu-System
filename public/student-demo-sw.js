/* Public synthetic showcase: no Cache Storage writes, no cached navigation.
 * The offline notice is embedded in the worker, not fetched from a URL. */
const OFFLINE_HTML = "<!doctype html>\n<html lang=\"fa\" dir=\"rtl\">\n  <head>\n    <meta charset=\"utf-8\" />\n    <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\" />\n    <meta name=\"theme-color\" content=\"#5b4ce2\" />\n    <title>ارتباط اینترنت برقرار نیست | دنا</title>\n    <style>\n      * { box-sizing: border-box; }\n      body { min-height: 100vh; margin: 0; display: grid; place-items: center; padding: 24px; color: #211b4f; background: #f7f6fb; font: 16px/2 sans-serif; text-align: center; }\n      main { width: min(100%, 420px); padding: 32px; border: 1px solid #e5e1f0; border-radius: 24px; background: white; }\n      a { display: inline-block; margin-top: 12px; padding: 8px 22px; border-radius: 12px; color: white; background: #5b4ce2; text-decoration: none; }\n    </style>\n  </head>\n  <body><main><h1>اینترنت در دسترس نیست</h1><p>این نسخه نمایشی به اینترنت نیاز دارد؛ محتوای درس و اطلاعات حساب آفلاین در دسترس نیستند. اتصال را بررسی و دوباره تلاش کنید.</p><a href=\"/student-demo\">تلاش دوباره</a></main></body>\n</html>\n";

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    // Remove only cache namespaces previously owned by Dena's student workers.
    for (const key of await caches.keys()) {
      if (key.startsWith("dena-public-demo-offline-") || key === "dena-student-shell-v1") {
        await caches.delete(key);
      }
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || request.mode !== "navigate" || url.origin !== self.location.origin ||
      !(url.pathname === "/student-demo" || url.pathname.startsWith("/student-demo/"))) return;
  event.respondWith((async () => {
    try {
      return await fetch(request, { cache: "no-store" });
    } catch {
      return new Response(OFFLINE_HTML, {
        status: 503,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
  })());
});
