import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { readJournal, runPlan, validate } from "../src/guard.ts";

const setup = () => {
  const dir = mkdtempSync(join(tmpdir(), "guard-"));
  return { dir, journal: join(dir, ".guard", "journal.jsonl") };
};

// Step commands run in the system shell, so use node to behave the same in cmd.exe and sh.
const node = (code: string) => `node -e "${code}"`;
const ok = node("process.exit(0)");
const bad = node("process.exit(1)");
const exists = (file: string) => node(`require('fs').accessSync('${file}')`);

test("passes when the run and the check both succeed", () => {
  const { dir, journal } = setup();
  const run = node("require('fs').writeFileSync('a.txt', 'hi')");
  assert.equal(runPlan([{ id: "a", run, check: exists("a.txt") }], dir, journal), "passed");
});

test("does not trust a step whose check fails, and stops there", () => {
  const { dir, journal } = setup();
  const steps = [
    { id: "a", run: ok, check: bad, retries: 1 },
    { id: "b", run: ok, check: ok },
  ];
  assert.equal(runPlan(steps, dir, journal), "failed");
  assert.deepEqual(readJournal(journal).map((e) => [e.id, e.status]), [["a", "failed"], ["a", "failed"]]);
});

test("stops at once when a step says it is unsure", () => {
  const { dir, journal } = setup();
  const run = node("console.log('which database?'); process.exit(3)");
  assert.equal(runPlan([{ id: "a", run, check: ok, retries: 5 }], dir, journal), "needs_human");
  assert.equal(readJournal(journal).length, 1);
});

test("resumes without repeating passed steps, but reruns an edited one", () => {
  const { dir, journal } = setup();
  const step = { id: "a", run: node("require('fs').appendFileSync('count.txt', 'x')"), check: ok };
  runPlan([step], dir, journal);
  runPlan([step], dir, journal);
  assert.equal(readJournal(journal).length, 1);
  runPlan([{ ...step, check: exists("count.txt") }], dir, journal);
  assert.equal(readJournal(journal).length, 2);
});

test("rejects a plan with a step that has no check", () => {
  assert.throws(() => validate([{ id: "a", run: ok }]), /id, run and check/);
});
