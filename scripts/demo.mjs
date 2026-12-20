// Cross-platform launcher for the judge walkthrough.
// Runs the OpenUI spec generation, then Next.js in credential-free demo mode
// with the recorded Monid evidence pair available for replay.
import { spawnSync } from "node:child_process";

const env = {
  ...process.env,
  FLEET_DEMO_MODE: "1",
  FLEET_SHIP_CHECK_REPLAY: "1",
};

const shell = process.platform === "win32";
const run = (command, args) => spawnSync(command, args, { stdio: "inherit", shell, env });

const generate = run("npm", ["run", "generate"]);
if (generate.status !== 0) process.exit(generate.status ?? 1);

const host = process.env.FLEET_DEMO_HOST ?? "127.0.0.1";
const dev = run("node", ["node_modules/next/dist/bin/next", "dev", "--hostname", host]);
process.exit(dev.status ?? 1);
