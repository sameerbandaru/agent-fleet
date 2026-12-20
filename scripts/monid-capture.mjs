// Operator-run Monid API client for the Check before shipping evidence.
//
// It is NOT called by the app at runtime and the demo never needs it: the
// bundled replay uses the two saved captures under demo/ship-check/evidence.
// Use this script only to discover/inspect endpoints or to make a new, paid
// capture after explicit approval. It refuses unpriced runs, enforces a USD cap
// before calling /v1/run, never retries a paid run automatically, and writes
// raw results only under the gitignored .data folder.
//
// Usage:
//   node scripts/monid-capture.mjs discover "context.dev web scrape screenshot markdown"
//   node scripts/monid-capture.mjs inspect <provider> <endpoint>
//   node scripts/monid-capture.mjs list
//   node scripts/monid-capture.mjs get <runId>
//   node scripts/monid-capture.mjs capture <provider> <endpoint> --input '{"url":"https://..."}' --label approved --max-usd 0.01 --yes
//
// Key: set MONID_API_KEY in the environment or in the ignored .env.local file.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const API = "https://api.monid.ai";

async function readKey() {
  if (process.env.MONID_API_KEY) return process.env.MONID_API_KEY;
  for (const file of [".env.local", ".env"]) {
    try {
      const text = await readFile(resolve(file), "utf8");
      const match = text.match(/^\s*MONID_API_KEY\s*=\s*["']?([^"'\r\n]+)["']?\s*$/m);
      if (match) return match[1];
    } catch {
      // Missing optional env file.
    }
  }
  return "";
}

async function call(method, path, body) {
  const key = await readKey();
  if (!key) {
    throw new Error("MONID_API_KEY is not set. Add it to the environment or the ignored .env.local file.");
  }
  const response = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  if (!response.ok) {
    const code = data?.code ?? response.status;
    const message = data?.message ?? response.statusText;
    const error = new Error(`Monid API ${code}: ${message}`);
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return { status: response.status, data };
}

function usd(value) {
  return typeof value === "number" && Number.isFinite(value) ? `$${value.toFixed(4)}` : "unknown";
}

function costOf(run) {
  if (run?.cost && typeof run.cost.value === "number") return { value: run.cost.value, currency: run.cost.currency ?? "USD" };
  const reported = run?.billing?.reportedCost;
  if (reported && typeof reported.value === "number") {
    const value = reported.unit === "MICRO_DOLLAR" ? reported.value / 1_000_000 : reported.value;
    return { value, currency: reported.currency ?? "USD" };
  }
  return null;
}

function priceOf(endpoint) {
  const price = endpoint?.price;
  if (!price || typeof price.amount !== "number" || !Number.isFinite(price.amount)) return null;
  return price;
}

function argValue(args, flag, fallback) {
  const index = args.indexOf(flag);
  return index >= 0 && args[index + 1] !== undefined ? args[index + 1] : fallback;
}

function hasFlag(args, flag) {
  return args.includes(flag);
}

async function discover(args) {
  const query = args[0];
  if (!query) throw new Error("Usage: discover <query> [--limit 5]");
  const limit = Number(argValue(args, "--limit", "5"));
  const { data } = await call("POST", "/v1/discover", { query, limit });
  console.log(`Query: ${data.query} (${data.count} results)`);
  for (const result of data.results ?? []) {
    const price = result.price;
    console.log(`- ${result.provider} ${result.endpoint}  ${price ? `${price.type} ${usd(price.amount)} ${price.currency ?? ""}` : "price unknown"}`);
    console.log(`  ${result.providerName ?? result.provider}: ${result.description ?? ""}`);
  }
}

async function inspect(args) {
  const [provider, endpoint] = args;
  if (!provider || !endpoint) throw new Error("Usage: inspect <provider> <endpoint>");
  const { data } = await call("POST", "/v1/inspect", { provider, endpoint });
  const price = priceOf(data);
  console.log(`${data.providerName ?? data.provider} ${data.endpoint}`);
  console.log(`Description: ${data.description ?? "none"}`);
  console.log(`Price: ${price ? `${price.type} ${usd(price.amount)} ${price.currency ?? ""}` : "unknown (do not run)"}`);
  if (data.notes?.length) console.log(`Notes: ${data.notes.join("; ")}`);
  if (data.docUrl) console.log(`Docs: ${data.docUrl}`);
  console.log("Input schema:");
  console.log(JSON.stringify(data.inputSchema ?? null, null, 2));
}

async function list(args) {
  const limit = Number(argValue(args, "--limit", "10"));
  const cursor = argValue(args, "--cursor", "");
  const query = `limit=${encodeURIComponent(limit)}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
  const { data } = await call("GET", `/v1/runs?${query}`);
  for (const run of data.items ?? []) {
    const cost = costOf(run);
    console.log(`${run.runId}  ${run.status}  HTTP ${run.providerResponse?.httpStatus ?? "?"}  ${usd(cost?.value)}  ${run.provider} ${run.endpoint}  ${run.createdAt}`);
  }
  if (data.cursor) console.log(`More runs available with --cursor ${data.cursor}`);
}

async function get(args) {
  const runId = args[0];
  if (!runId) throw new Error("Usage: get <runId> [--json]");
  const { data } = await call("GET", `/v1/runs/${encodeURIComponent(runId)}`);
  if (hasFlag(args, "--json")) {
    console.log(JSON.stringify(data, null, 2));
    return;
  }
  const cost = costOf(data);
  console.log(`Run: ${data.runId}`);
  console.log(`Status: ${data.status} · provider HTTP ${data.providerResponse?.httpStatus ?? "?"}`);
  console.log(`Endpoint: ${data.provider} ${data.endpoint}`);
  console.log(`Cost: ${usd(cost?.value)} ${cost?.currency ?? ""}`);
  console.log(`Created: ${data.createdAt ?? "?"} · Completed: ${data.completedAt ?? "?"}`);
  if (data.providerResponse?.error) console.log(`Provider error: ${JSON.stringify(data.providerResponse.error)}`);
  console.log(`Output: ${data.output == null ? "null" : `${Array.isArray(data.output) ? data.output.length + " items" : typeof data.output}`}`);
}

async function capture(args) {
  const [provider, endpoint] = args;
  if (!provider || !endpoint) {
    throw new Error("Usage: capture <provider> <endpoint> --input '<json>' --label <name> [--max-usd 0.01] --yes");
  }
  const label = argValue(args, "--label", "capture").replace(/[^A-Za-z0-9._-]+/g, "-");
  const maxUsd = Number(argValue(args, "--max-usd", "0.01"));
  if (!Number.isFinite(maxUsd) || maxUsd <= 0) throw new Error("--max-usd must be a positive USD amount");
  const inputFile = argValue(args, "--input-file", "");
  const inputText = inputFile ? await readFile(resolve(inputFile), "utf8") : argValue(args, "--input", "");
  if (!inputText) throw new Error("Provide --input '<json>' or --input-file <path>");
  let input;
  try {
    input = JSON.parse(inputText);
  } catch {
    throw new Error("--input must be valid JSON");
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("--input must be a JSON object");

  const { data: details } = await call("POST", "/v1/inspect", { provider, endpoint });
  const price = priceOf(details);
  if (!price) throw new Error("This endpoint has no listed USD price. Refusing to run an unpriced capture.");
  if (price.type !== "PER_CALL" && !hasFlag(args, "--allow-metered")) {
    throw new Error(`Endpoint pricing is ${price.type}, so the final cost can exceed the unit price. Refusing unless --allow-metered is passed after reviewing the endpoint.`);
  }
  const unitCost = price.amount + (typeof price.flatFee === "number" ? price.flatFee : 0);
  if (unitCost > maxUsd) {
    throw new Error(`Endpoint price ${usd(unitCost)} exceeds the approved cap ${usd(maxUsd)}. Refusing to run.`);
  }
  const estimate = price.type === "PER_CALL" ? `${usd(unitCost)} (${price.type})` : `at least ${usd(unitCost)} (${price.type}; total depends on result count)`;
  console.log(`${details.providerName ?? provider} ${endpoint}`);
  console.log(`Listed price: ${estimate}; cap: ${usd(maxUsd)}; label: ${label}`);
  if (!hasFlag(args, "--yes")) {
    console.log("Dry run only. Re-run with --yes to spend and execute the capture.");
    process.exitCode = 1;
    return;
  }

  const started = await call("POST", "/v1/run", { provider, endpoint, input });
  let run = started.data;
  if (started.status === 202 && run?.runId) {
    const timeoutMs = Number(argValue(args, "--poll-seconds", "180")) * 1000;
    const deadline = Date.now() + timeoutMs;
    console.log(`Run ${run.runId} accepted; polling for up to ${Math.round(timeoutMs / 1000)}s.`);
    while (Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 3000));
      const polled = await call("GET", `/v1/runs/${encodeURIComponent(run.runId)}`);
      run = polled.data;
      if (run.status === "COMPLETED" || run.status === "FAILED") break;
    }
  }
  if (!run?.runId) throw new Error("Monid did not return a run ID");

  const cost = costOf(run);
  const httpStatus = run.providerResponse?.httpStatus;
  console.log(`Run: ${run.runId}`);
  console.log(`Status: ${run.status ?? "unknown"} · provider HTTP ${httpStatus ?? "?"} · cost ${usd(cost?.value)} ${cost?.currency ?? ""}`);

  await mkdir(resolve(".data", "monid-captures"), { recursive: true });
  const outputPath = resolve(".data", "monid-captures", `${label}-${run.runId}.json`);
  await writeFile(outputPath, JSON.stringify({ label, endpoint: `${provider} ${endpoint}`, input, run }, null, 2));
  console.log(`Saved raw run record to ${outputPath} (ignored by git; do not publish receipts or keys).`);

  if (run.status !== "COMPLETED") throw new Error(`Run ended with status ${run.status ?? "unknown"}`);
  if (typeof httpStatus === "number" && (httpStatus < 200 || httpStatus >= 300)) {
    throw new Error(`Provider returned HTTP ${httpStatus}; no usable capture. Provider errors are not charged.`);
  }
  if (!run.output) throw new Error("Run completed without output");
  console.log("Capture completed. Review the output and provider HTTP status before using it as evidence.");
}

const [command, ...rest] = process.argv.slice(2);
try {
  if (command === "discover") await discover(rest);
  else if (command === "inspect") await inspect(rest);
  else if (command === "list") await list(rest);
  else if (command === "get") await get(rest);
  else if (command === "capture") await capture(rest);
  else {
    console.error("Commands: discover | inspect | list | get | capture. See the header of scripts/monid-capture.mjs.");
    process.exitCode = 2;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
