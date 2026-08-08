import { copyFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const envPath = resolve(root, ".env");
const envExamplePath = resolve(root, ".env.example");

function run(command: string, args: string[]) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: "inherit",
    shell: false,
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

if (!existsSync(envPath)) {
  if (!existsSync(envExamplePath)) {
    console.error("Missing .env.example — cannot create .env");
    process.exit(1);
  }
  copyFileSync(envExamplePath, envPath);
  console.log("Created .env from .env.example");
} else {
  console.log(".env already exists — leaving it unchanged");
}

console.log("Starting Postgres...");
run("docker", ["compose", "up", "-d"]);

console.log("Waiting for Postgres to accept connections...");
run("pnpm", [
  "exec",
  "tsx",
  "--env-file-if-exists=.env",
  "scripts/wait-for-postgres.ts",
]);

console.log("Applying schema...");
run("pnpm", ["db:push"]);

console.log("Seeding demo data...");
run("pnpm", ["db:seed"]);

console.log("\nSetup complete. Run `pnpm dev` and open http://localhost:4000");
