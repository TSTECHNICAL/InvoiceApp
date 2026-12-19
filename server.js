/**
 * Starts the backend API and the frontend dev server together.
 *
 * Usage: npm run dev
 *   - backend  -> http://localhost:4000
 *   - frontend -> http://localhost:5173
 */
const { spawn } = require("child_process");
const path = require("path");

const root = __dirname;

const targets = [
  { name: "backend", cwd: path.join(root, "backend"), command: "npm start" },
  { name: "frontend", cwd: path.join(root, "frontend"), command: "npm run dev" },
];

const children = [];
let shuttingDown = false;

function killChild(child) {
  if (!child || child.killed) return;
  if (process.platform === "win32") {
    // Kills the whole process tree (npm -> node -> ...).
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
      stdio: "ignore",
    });
  } else {
    try {
      child.kill("SIGTERM");
    } catch {
      /* ignore */
    }
  }
}

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    killChild(child);
  }
  process.exit(code);
}

function start({ name, cwd, command }) {
  const child = spawn(command, {
    cwd,
    shell: true,
    stdio: "inherit",
    env: process.env,
  });

  child.on("error", (err) => {
    console.error(`[${name}] failed to start: ${err.message}`);
    shutdown(1);
  });

  child.on("exit", (code) => {
    console.log(`[${name}] stopped (exit code ${code ?? 0})`);
    shutdown(code ?? 0);
  });

  children.push(child);
}

for (const target of targets) {
  start(target);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
