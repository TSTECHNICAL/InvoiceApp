import { spawn } from "child_process";
import path from "path";

const publicPort = process.env.PORT || 3000;
const backendPort = process.env.BACKEND_PORT || 4000;
const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";

const backend = spawn(npmCmd, ["start"], {
  cwd: path.join(process.cwd(), "backend"),
  stdio: "inherit",
  env: { ...process.env, PORT: String(backendPort) },
});

const frontend = spawn(
  npmCmd,
  ["run", "start", "--", "-p", String(publicPort), "-H", "0.0.0.0"],
  {
    cwd: path.join(process.cwd(), "frontend"),
    stdio: "inherit",
    env: {
      ...process.env,
      PORT: String(publicPort),
      BACKEND_INTERNAL_URL: `http://127.0.0.1:${backendPort}`,
    },
  }
);

const shutdown = (code = 0) => {
  backend.kill();
  frontend.kill();
  process.exit(code);
};

backend.on("exit", (code) => shutdown(code || 1));
frontend.on("exit", (code) => shutdown(code || 1));
process.on("SIGTERM", () => shutdown(0));
process.on("SIGINT", () => shutdown(0));
