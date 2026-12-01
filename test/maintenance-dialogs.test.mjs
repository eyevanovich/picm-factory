import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { createMaintenanceConfigStore } from "../shared/runtime/maintenance-config-store.ts";
import { createMaintenanceController } from "../shared/runtime/maintenance-controller.ts";
import { fixture, harness, oldDue } from "./helpers/maintenance-extension-harness.mjs";

test("session-only dismissal does not change cadence", async (t) => {
  const cwd = fixture(t, oldDue("nudge"));
  const h = harness({ selectResult: "Dismiss for this session" });
  const before = readFileSync(join(cwd, ".picm/config.json"), "utf8");
  await h.handlers.get("session_start")({}, h.context(cwd));
  assert.deepEqual(h.selections[0], { title: "PiCM maintenance is due", items: ["Run Now", "Dismiss for this session", "Remind me in 1 day", "Remind me in 1 week"] });
  assert.equal(h.sent.length, 0);
  assert.equal(h.widgets.has("picm-maintenance-reminder"), false);
  assert.equal(readFileSync(join(cwd, ".picm/config.json"), "utf8"), before);
});

for (const [choice, days, mode] of [["Remind me in 1 day", 1, "automatic"], ["Remind me in 1 week", 7, "nudge"]]) {
  test(`${choice} survives restart; manual completion restarts the regular interval`, async (t) => {
    const maintenance = oldDue(mode);
    const cwd = fixture(t, maintenance);
    const file = join(cwd, ".picm/config.json");
    const initial = { maintenance, lastCompletedAt: maintenance.lastCycleAt, privacy: { excludedPaths: ["private"] }, custom: "keep" };
    writeFileSync(file, JSON.stringify(initial));
    const h = harness({ selectResult: choice });
    const before = Date.now();
    await h.handlers.get("session_start")({}, h.context(cwd));
    const after = Date.now();
    assert.equal(h.sent.length, 0);
    const { snoozedUntil, ...unchanged } = JSON.parse(readFileSync(file, "utf8"));
    assert.deepEqual(unchanged, initial);
    const selectedAt = Date.parse(snoozedUntil) - days * 86_400_000;
    assert.ok(before <= selectedAt && selectedAt <= after);

    const fresh = harness();
    await fresh.handlers.get("session_start")({}, fresh.context(cwd));
    assert.deepEqual(fresh.selections, []);
    const at = (timestamp) => createMaintenanceController({ store: createMaintenanceConfigStore({ cwd }), now: () => timestamp });
    const expiry = Date.parse(snoozedUntil);
    assert.equal((await at(expiry - 1).startupProbe({ mode: "tui" })).reason, "snoozed");
    assert.equal((await at(expiry).startupProbe({ mode: "tui" })).action, "due");

    await fresh.commands.get("picm-maintain").handler("balanced", fresh.context(cwd));
    assert.equal(JSON.parse(readFileSync(file, "utf8")).snoozedUntil, snoozedUntil);
    const completed = (await fresh.tool.execute("complete", { action: "complete" }, undefined, undefined, fresh.context(cwd))).details;
    assert.equal(completed.committed, true);
    const saved = JSON.parse(readFileSync(file, "utf8"));
    assert.equal(saved.snoozedUntil, undefined);
    assert.equal(saved.lastCompletedAt, completed.lastCompletedAt);
    assert.equal(saved.maintenance.lastCycleAt, saved.lastCompletedAt);
    assert.deepEqual(saved.maintenance.interval, maintenance.interval);
    const due = Date.parse(saved.lastCompletedAt) + 86_400_000;
    assert.equal((await at(due - 1).startupProbe({ mode: "tui" })).reason, "not-due");
    assert.equal((await at(due).startupProbe({ mode: "tui" })).action, "due");
  });
}

test("a snooze selection cannot overwrite a newer snooze from another session", async (t) => {
  const cwd = fixture(t, oldDue("nudge"));
  const file = join(cwd, ".picm/config.json");
  let saved;
  const first = harness({ selectHandler: async () => {
    const second = harness({ selectResult: "Remind me in 1 week" });
    await second.handlers.get("session_start")({}, second.context(cwd));
    saved = readFileSync(file, "utf8");
    return "Remind me in 1 day";
  } });
  await first.handlers.get("session_start")({}, first.context(cwd));
  assert.match(first.notifications.at(-1).message, /REMINDER_SNOOZE_CONFLICT/);
  assert.equal(readFileSync(file, "utf8"), saved);
});

test("Run Now sends an ordinary maintenance request and does not reset cadence", async (t) => {
  const cwd = fixture(t, oldDue("automatic"));
  const h = harness({ selectHandler: (_title, items) => items.includes("Run Now") ? "Run Now" : items[0] });
  const before = readFileSync(join(cwd, ".picm/config.json"), "utf8");
  await h.handlers.get("session_start")({}, h.context(cwd));
  assert.equal(h.sent.length, 1);
  assert.equal(h.sent[0], "Running /picm-maintain (strict).");
  assert.equal(h.instructions[0].display, false);
  assert.match(h.instructions[0].content, /Mode: maintain/);
  assert.match(h.instructions[0].content, /One-run depth: strict/);
  assert.deepEqual(h.deliveries.map(({ type, options }) => ({ type, options })), [
    { type: "custom", options: { deliverAs: "nextTurn" } },
    { type: "user", options: { deliverAs: "followUp" } },
  ]);
  assert.equal(readFileSync(join(cwd, ".picm/config.json"), "utf8"), before);
});

test("failed reminder dialog clears UI and does not advance cadence", async (t) => {
  const cwd = fixture(t, oldDue("nudge"));
  const h = harness({ selectHandler: () => { throw new Error("synthetic UI failure"); } });
  const before = readFileSync(join(cwd, ".picm/config.json"), "utf8");
  await h.handlers.get("session_start")({}, h.context(cwd));
  assert.equal(h.widgets.has("picm-maintenance-reminder"), false);
  assert.equal(h.sent.length, 0);
  assert.match(h.notifications.at(-1).message, /could not be presented/);
  assert.equal(readFileSync(join(cwd, ".picm/config.json"), "utf8"), before);
});

test("Run Now honors Balanced depth and a dismissed depth leaves cadence due", async (t) => {
  for (const depth of ["balanced", "dismissed"]) {
    await t.test(depth, async (t) => {
      const cwd = fixture(t, oldDue("nudge"));
      const before = readFileSync(join(cwd, ".picm/config.json"), "utf8");
      const h = harness({ selectHandler: (_title, items) => items.includes("Run Now") ? "Run Now" :
        depth === "balanced" ? items[1] : undefined });
      await h.handlers.get("session_start")({}, h.context(cwd));
      assert.equal(h.selections.length, 2);
      assert.equal(h.sent.length, depth === "balanced" ? 1 : 0);
      assert.equal(h.instructions.length, depth === "balanced" ? 1 : 0);
      if (depth === "balanced") assert.match(h.instructions[0].content, /One-run depth: balanced/);
      assert.equal(readFileSync(join(cwd, ".picm/config.json"), "utf8"), before);
    });
  }
});

test("reload does not re-offer a dismissed reminder in the same session", async (t) => {
  const cwd = fixture(t, oldDue("nudge"));
  const h = harness({ selectResult: "Dismiss for this session" });
  const ctx = h.context(cwd);
  await h.handlers.get("session_start")({ reason: "startup" }, ctx);
  await h.handlers.get("session_shutdown")({ reason: "reload" }, ctx);
  await h.handlers.get("session_start")({ reason: "reload" }, ctx);
  assert.equal(h.selections.length, 1);
  assert.equal(h.sent.length, 0);
});

test("shutdown only clears reminder presentation", async (t) => {
  const cwd = fixture(t, oldDue("nudge"));
  const h = harness({ selectResult: undefined });
  const ctx = h.context(cwd);
  const before = readFileSync(join(cwd, ".picm/config.json"), "utf8");
  await h.handlers.get("session_start")({}, ctx);
  await h.handlers.get("session_shutdown")({}, ctx);
  assert.equal(h.widgets.has("picm-maintenance-reminder"), false);
  assert.equal(readFileSync(join(cwd, ".picm/config.json"), "utf8"), before);
});
