import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { readJournal, runPlan, validate } from "./guard.ts";

const planPath = process.argv[2];
if (!planPath) {
  console.error("usage: cli.ts <plan.json>");
  process.exit(2);
}
const cwd = dirname(resolve(planPath));
const journal = join(cwd, ".guard", "journal.jsonl");
const steps = validate(JSON.parse(readFileSync(planPath, "utf8")).steps);
const result = runPlan(steps, cwd, journal);

for (const e of readJournal(journal)) console.log(`${e.status.padEnd(11)} ${e.id} (try ${e.attempt}) ${e.detail}`);
console.log(`\nresult: ${result}`);
process.exit(result === "passed" ? 0 : 1);
