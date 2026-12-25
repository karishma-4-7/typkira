import { spawn } from "node:child_process";
import { resolve } from "node:path";

const apiPort = Number(process.env.TYPEFORGE_API_PORT || 3001);
const apiUrl = `http://127.0.0.1:${apiPort}/api/health`;
const children = [];

let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) if (!child.killed) child.kill("SIGTERM");
  setTimeout(() => process.exit(code), 250).unref();
}

function track(child, name) {
  children.push(child);
  child.on("error", (cause) => {
    console.error(`Could not start ${name}:`, cause.message);
    stop(1);
  });
  child.on("exit", (code) => {
    if (!stopping && code !== 0) stop(code || 1);
  });
  return child;
}

async function waitForApi(child) {
  const deadline = Date.now() + 20_000;
  let lastError = "not ready";
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error("The API process exited before it became ready.");
    }
    try {
      const response = await fetch(apiUrl, { signal: AbortSignal.timeout(800) });
      if (response.ok) return;
      lastError = `health check returned HTTP ${response.status}`;
    } catch (cause) {
      lastError = cause instanceof Error ? cause.message : String(cause);
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 250));
  }
  throw new Error(`API did not become ready at ${apiUrl} within 20 seconds (${lastError}).`);
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));

try {
  const api = track(
    spawn(process.execPath, ["server/index.js"], {
      stdio: "inherit",
      env: { ...process.env, PORT: String(apiPort) },
    }),
    "API server"
  );
  await waitForApi(api);
  console.log(`[dev] API ready at http://127.0.0.1:${apiPort}`);
  track(
    spawn(
      process.execPath,
      [resolve("node_modules/vite/bin/vite.js"), "--host", "0.0.0.0", "--port", "3000"],
      { stdio: "inherit" }
    ),
    "Vite"
  );
} catch (cause) {
  console.error("Development startup failed:", cause instanceof Error ? cause.message : cause);
  stop(1);
}
