"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");

(async () => {
  const root = path.resolve(__dirname, "..");
  const site = path.join(root, "Colony Origins 2");
  const server = spawn("python3", ["-m", "http.server", "8765", "--directory", site], {
    cwd: root,
    stdio: "ignore"
  });
  let browser;
  try {
    await new Promise(resolve => setTimeout(resolve, 700));
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => {
      if (message.type() === "error") errors.push(message.text());
    });

    await page.goto("http://127.0.0.1:8765/", { waitUntil: "load" });
    await page.locator("#startColonyButton").click();
    try {
      await page.waitForFunction(() => window.Game && Game.isRunning(), null, { timeout: 15000 });
    } catch (error) {
      throw new Error("Game startup timed out. Browser errors: " + errors.join(" | ") + " ; " + error.message);
    }
    assert.equal(await page.locator("#newGameScreen").isVisible(), false);

    await page.locator('[data-menu="colonists"]').click();
    assert.equal(await page.locator("#colonistsRosterPanel").isVisible(), true);
    assert.ok(await page.locator("#colonistsRoster .rosterColonist").count() >= 3);
    await page.locator("#closeColonistsRoster").click();

    await page.locator('[data-menu="animals"]').click();
    assert.equal(await page.locator("#wildlifePanel").isVisible(), true);
    assert.ok(await page.locator("#wildlifeList .wildlifeRow").count() > 0);
    await page.locator("#closeWildlifePanel").click();

    await page.locator('[data-menu="work"]').click();
    assert.equal(await page.locator("#workPanel").isVisible(), true);
    assert.ok(await page.locator("#workPriorityTable select").count() >= 3);
    await page.locator("#workPriorityTable select").first().selectOption("0");
    await page.locator("#closeWorkPanel").click();

    await page.locator('[data-menu="research"]').click();
    assert.equal(await page.locator("#researchPanel").isVisible(), true);
    assert.ok(await page.locator("#researchProjects .researchCard").count() >= 4);

    await page.locator('[data-menu="construction"]').click();
    assert.equal(await page.locator("#researchPanel").isVisible(), false);
    assert.equal(await page.locator("#constructionPanel").isVisible(), true);
    assert.ok(await page.locator(".buildingChoice").count() > 0);
    await page.locator("#closeConstructionPanel").click();

    await page.locator('[data-menu="storage"]').click();
    assert.equal(await page.locator("#storagePanel").isVisible(), true);
    assert.ok(await page.locator("#storageZones .storageZoneRow").count() >= 1);
    await page.locator("#closeStoragePanel").click();

    const savedWood = await page.evaluate(() => Resources.get("wood"));
    await page.locator("#saveButton").click();
    assert.equal(await page.evaluate(() => Game.hasSave()), true);
    await page.evaluate(() => Resources.add("wood", 99));
    await page.locator('[data-menu="work"]').click();
    assert.equal(await page.locator("#workPanel").isVisible(), true);
    await page.locator("#loadButton").click();
    await page.waitForFunction(value => Resources.get("wood") === value, savedWood, { timeout: 10000 });
    await page.locator('[data-menu="work"]').click();
    assert.equal(await page.locator("#workPanel").isVisible(), true);
    await page.evaluate(() => Game.load());
    await page.waitForFunction(() => Game.isRunning());
    assert.equal(await page.locator("#workPanel").isVisible(), false);
    assert.equal(await page.evaluate(() => Game.isRunning()), true);

    await page.locator("#pauseButton").click();
    assert.equal(await page.evaluate(() => Game.isPaused()), true);
    const pausedTime = await page.evaluate(() => Game.getTime());
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => Game.getTime()), pausedTime);
    await page.locator("#pauseButton").click();
    assert.equal(await page.evaluate(() => Game.isPaused()), false);

    assert.deepEqual(errors, [], "La page ne doit produire aucune erreur JavaScript.");
    await page.evaluate(() => Game.stop());
    process.stdout.write("Browser smoke test passed: startup, work priorities, construction, storage and pause/resume.\n");
  } finally {
    if (browser) await browser.close();
    server.kill("SIGTERM");
  }
})().catch(error => {
  process.stderr.write((error && error.stack) || String(error));
  process.exitCode = 1;
});
