import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";

export interface Step {
  id: string;
  run: string;
  check: string;
  retries?: number;
  timeoutSec?: number;
}

export type Status = "passed" | "failed" | "needs_human";

export interface Entry {
  id: string;
  hash: string;
  status: Status;
  attempt: number;
  detail: string;
  at: string;
}

/** A step exits with this code to say "I am not sure, ask a person". */
export const UNSURE = 3;

export function validate(steps: unknown): Step[] {
  if (!Array.isArray(steps) || steps.length === 0) throw new Error("plan needs a non-empty steps array");
  const seen = new Set<string>();
  for (const s of steps as Step[]) {
    if (!s?.id || !s.run || !s.check) throw new Error("every step needs id, run and check");
    if (seen.has(s.id)) throw new Error(`duplicate step id: ${s.id}`);
    seen.add(s.id);
  }
  return steps as Step[];
}

const hashOf = (s: Step) => createHash("sha256").update(`${s.run}\0${s.check}`).digest("hex").slice(0, 12);

export function readJournal(path: string): Entry[] {
  if (!existsSync(path)) return [];
  return readFileSync(path, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as Entry);
}

function sh(command: string, cwd: string, timeoutSec: number) {
  const r = spawnSync(command, { shell: true, cwd, encoding: "utf8", timeout: timeoutSec * 1000 });
  const output = `${r.stdout ?? ""}${r.stderr ?? ""}${r.error?.message ?? ""}`.trim().slice(-500);
  return { code: r.status ?? 1, output };
}

export function runPlan(steps: Step[], cwd: string, journal: string): Status {
  mkdirSync(dirname(journal), { recursive: true });
  const done = new Set(readJournal(journal).filter((e) => e.status === "passed").map((e) => `${e.id}:${e.hash}`));

  for (const step of steps) {
    const hash = hashOf(step);
    if (done.has(`${step.id}:${hash}`)) continue;

    const record = (status: Status, attempt: number, detail: string) =>
      appendFileSync(journal, JSON.stringify({ id: step.id, hash, status, attempt, detail, at: new Date().toISOString() }) + "\n");

    const attempts = 1 + (step.retries ?? 0);
    let passed = false;
    for (let attempt = 1; attempt <= attempts && !passed; attempt++) {
      const timeout = step.timeoutSec ?? 600;
      const run = sh(step.run, cwd, timeout);
      if (run.code === UNSURE) {
        record("needs_human", attempt, run.output || "step asked for a human");
        return "needs_human";
      }
      // The check runs separately: a step saying it succeeded is not proof.
      const check = run.code === 0 ? sh(step.check, cwd, timeout) : run;
      passed = run.code === 0 && check.code === 0;
      record(passed ? "passed" : "failed", attempt, passed ? "" : check.output);
    }
    if (!passed) return "failed";
  }
  return "passed";
}
