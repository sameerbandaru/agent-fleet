// Real-browser check for the Check before shipping screen.
// Optional developer tool: it is not a project dependency. Run once with:
//   npm install --no-save --package-lock=false --ignore-scripts playwright@1.66.0
// Start the demo (`npm run demo`), then:
//   node scripts/verify-ship-check.mjs --base http://127.0.0.1:3000 --shots demo/screenshots
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";

let chromium;
try {
  ({ chromium } = await import("playwright"));
} catch {
  console.error("Playwright is not installed. Run: npm install --no-save --package-lock=false --ignore-scripts playwright@1.66.0");
  process.exit(2);
}

const args = process.argv.slice(2);
const valueAfter = (flag, fallback) => {
  const index = args.indexOf(flag);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const base = valueAfter("--base", "http://127.0.0.1:3000").replace(/\/$/, "");
const shots = valueAfter("--shots", "");
if (shots) await mkdir(resolve(shots), { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(String(error)));
  await page.goto(`${base}/?demo=1`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.getByRole("heading", { name: "Check before shipping" }).waitFor();
  if (shots) await page.screenshot({ path: resolve(shots, "morning-brief.png"), fullPage: false });

  await page.getByRole("button", { name: "Check preview" }).click();
  await page.getByText("Approved reference", { exact: true }).first().waitFor();
  await page.getByText("OpenUI program · 7 statements").waitFor();
  await page.waitForFunction(() => {
    const nodes = [...document.querySelectorAll('[aria-label="Approved and candidate screenshots"] img')];
    return nodes.length === 2 && nodes.every(node => node.complete && node.naturalWidth > 0);
  }, null, { timeout: 60_000 });
  const images = await page.locator('[aria-label="Approved and candidate screenshots"] img').evaluateAll(
    nodes => nodes.map(node => ({ complete: node.complete, width: node.naturalWidth, height: node.naturalHeight })),
  );
  assert.equal(images.length, 2);
  for (const image of images) assert.ok(image.complete && image.width > 0 && image.height > 0, "saved capture did not load");
  if (shots) {
    const card = page.locator("section.box").filter({ has: page.getByRole("heading", { name: "Check before shipping" }) });
    await card.scrollIntoViewIfNeeded();
    await card.screenshot({ path: resolve(shots, "ship-check-open.png") });
  }

  const approved = page.locator('[aria-label="Approved and candidate screenshots"] img').nth(1);
  await page.getByRole("button", { name: "Show approved" }).click();
  assert.match(await approved.getAttribute("style"), /inset\(0(?:px)? 0%/);
  await page.getByRole("button", { name: "Show candidate" }).click();
  assert.match(await approved.getAttribute("style"), /inset\(0(?:px)? 100%/);
  const slider = page.getByLabel("Compare screenshots");
  await slider.fill("35");
  assert.match(await approved.getAttribute("style"), /inset\(0(?:px)? 65%/);

  await page.getByRole("button", { name: "Copy fix request" }).click();
  await page.getByText("Fix request copied.").waitFor();
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(clipboard, /Move the cancellation terms above Confirm booking/);

  await page.getByRole("button", { name: "Mark needs fix" }).click();
  await page.getByText("Marked as needing a fix. Nothing was sent.").waitFor();
  await page.reload({ waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.getByText("Marked as needing a fix", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Revisit this preview" }).click();
  await page.waitForFunction(() => {
    const nodes = [...document.querySelectorAll('[aria-label="Approved and candidate screenshots"] img')];
    return nodes.length === 2 && nodes.every(node => node.complete && node.naturalWidth > 0);
  }, null, { timeout: 60_000 });
  assert.equal(await page.getByRole("button", { name: "Mark needs fix" }).getAttribute("aria-pressed"), "true");
  await page.getByText("OpenUI program · 7 statements").click();
  assert.match(await page.locator("pre").first().innerText(), /root = Col\(\[decision, finding, compare, facts, copy, review\], 10\)/);

  // The sample replay board is a second viewable OpenUI Lang program.
  await page.getByRole("button", { name: "Open sample board" }).click();
  await page.getByText("Sample OpenUI board", { exact: false }).waitFor();
  await page.getByText("OpenUI program · 4 statements").click();
  assert.match(await page.locator(".openui-program pre").innerText(), /root = Col\(\[header, chart, details\]\)/);
  if (shots) await page.locator(".fleet-canvas").screenshot({ path: resolve(shots, "sample-board.png") });
  assert.deepEqual(errors, []);

  // Phone width: the OpenUI screen stacks without horizontal overflow.
  const phone = await browser.newContext({ viewport: { width: 320, height: 740 } });
  const mobile = await phone.newPage();
  await mobile.goto(`${base}/?demo=1`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await mobile.getByRole("button", { name: "Check preview" }).click();
  await mobile.getByText("Approved reference", { exact: true }).first().waitFor();
  await mobile.waitForFunction(() => {
    const nodes = [...document.querySelectorAll('[aria-label="Approved and candidate screenshots"] img')];
    return nodes.length === 2 && nodes.every(node => node.complete && node.naturalWidth > 0);
  }, null, { timeout: 60_000 });
  const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 1, `horizontal overflow at 320px: ${overflow}px`);
  if (shots) await mobile.screenshot({ path: resolve(shots, "ship-check-phone.png"), fullPage: true });
  await phone.close();

  console.log("Check before shipping passed: captures load, slider, copy, saved decision, OpenUI program, 320px layout.");
} finally {
  await browser.close();
}
