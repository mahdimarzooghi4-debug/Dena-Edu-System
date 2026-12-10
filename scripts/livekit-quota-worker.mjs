const sweepUrl = process.env.DENA_LIVEKIT_QUOTA_SWEEP_URL;
const workerToken = process.env.DENA_LIVEKIT_QUOTA_WORKER_TOKEN;
if (process.env.DENA_LIVEKIT_ENABLED !== "1" || !workerToken || workerToken.length < 32) {
  throw new Error("LiveKit quota worker configuration is incomplete");
}
let target;
try { target = new URL(sweepUrl); } catch { throw new Error("LiveKit quota worker URL is invalid"); }
if (target.protocol !== "https:" || target.username || target.password || target.search || target.hash) {
  throw new Error("LiveKit quota worker URL must be HTTPS without credentials or query");
}

let after = null;
let stopping = false;
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => { stopping = true; });
}
const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

while (!stopping) {
  const startedAt = Date.now();
  try {
    const response = await fetch(target, {
      method: "POST",
      headers: { authorization: `Bearer ${workerToken}`, ...(after ? { "x-dena-quota-after": after } : {}) },
      redirect: "error",
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
    if (response.status !== 200 && response.status !== 503) {
      process.stderr.write(`LiveKit quota sweep unavailable (HTTP ${response.status})\n`);
    } else {
      const result = await response.json();
      const validCounts = [result.closedRooms, result.failedRooms, result.scannedRooms]
        .every(value => Number.isSafeInteger(value) && value >= 0);
      const validCursor = result.nextAfter === null ||
        (typeof result.nextAfter === "string" &&
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(result.nextAfter));
      if (!validCounts || !validCursor || result.scannedRooms > 5000 ||
          result.closedRooms + result.failedRooms > result.scannedRooms ||
          (result.nextAfter !== null && (result.scannedRooms !== 5000 ||
            (after !== null && result.nextAfter.toLowerCase() <= after.toLowerCase()))) ||
          (response.status === 503) !== (result.failedRooms > 0)) {
        // A whole-page failure has no trusted cursor; retry the same page.
        process.stderr.write("LiveKit quota sweep response unavailable or invalid\n");
      } else {
        after = result.nextAfter;
        const message = `LiveKit quota page scanned ${result.scannedRooms}, closed ${result.closedRooms}, failed ${result.failedRooms} room(s)\n`;
        if (result.failedRooms > 0) process.stderr.write(message);
        else process.stdout.write(message);
      }
    }
  } catch {
    process.stderr.write("LiveKit quota sweep request failed\n");
  }
  await wait(Math.max(0, 1_000 - (Date.now() - startedAt)));
}
