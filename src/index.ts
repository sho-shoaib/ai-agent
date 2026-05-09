import "dotenv/config";
import { runAgent } from "./agent.js";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

function parseArgs(): string[] {
  const args = process.argv.slice(2);
  const flagIndex = args.indexOf("--competitors");

  if (flagIndex === -1 || flagIndex === args.length - 1) {
    console.error("Usage: npm start -- --competitors \"@handle1,@handle2\"");
    console.error("Example: npm start -- --competitors \"@OpenAI,@Google\"");
    process.exit(1);
  }

  const raw = args[flagIndex + 1];
  const handles = raw.split(",").map((h) => h.trim()).filter(Boolean);

  if (handles.length === 0) {
    console.error("Error: provide at least one Twitter handle.");
    process.exit(1);
  }

  return handles;
}

function validateEnv() {
  const missing: string[] = [];
  if (!process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY === "your_anthropic_api_key_here") {
    missing.push("ANTHROPIC_API_KEY");
  }
  if (!process.env.APIFY_API_TOKEN || process.env.APIFY_API_TOKEN === "your_apify_api_token_here") {
    missing.push("APIFY_API_TOKEN");
  }
  if (missing.length > 0) {
    console.error(`\nMissing required environment variables in .env:\n  ${missing.join("\n  ")}`);
    console.error("\nPlease fill in your API keys in the .env file and try again.");
    process.exit(1);
  }
}

async function openDashboard(filePath: string) {
  try {
    await execAsync(`open "${filePath}"`);
  } catch {
    console.log("Could not open browser automatically.");
  }
}

async function main() {
  validateEnv();
  const competitors = parseArgs();

  console.log("Twitter Competitor Intelligence Agent");
  console.log("======================================");
  console.log("Competitors:", competitors.join(", "));
  console.log("");

  try {
    await runAgent({ competitors, maxTweetsPerUser: 50 });

    const dashboardPath = "./output/dashboard.html";
    console.log(`\nDone! Dashboard saved to: ${dashboardPath}`);
    console.log("Opening in your browser...");
    await openDashboard(dashboardPath);
  } catch (err) {
    console.error("\nAgent failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  }
}

main();
