// Runs only inside a fresh sandbox. Keep credentials and messages out of command logs.
import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { run } from "./run.mjs";

try {
  const job = JSON.parse(readFileSync("job.json", "utf8"));
  unlinkSync("job.json");
  const result = await run(job);
  writeFileSync("result.json", JSON.stringify(result), { mode: 0o600 });
  process.exit(0);
} catch {
  process.exit(1);
}
