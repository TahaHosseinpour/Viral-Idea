// Hourly scheduler — polls every 30 minutes so velocity deltas are meaningful.
//
//   node src/scheduler.js   starts the long-running scheduler process
import "dotenv/config";
import cron from "node-cron";
import { runCollection } from "./collect.js";

async function tick() {
  try {
    await runCollection();
  } catch (err) {
    console.error("Collection error:", err.message);
  }
}

// Every 30 minutes
cron.schedule("*/30 * * * *", tick);

console.log("⏰ Scheduler running — collecting every 30 minutes");
console.log("   Running first collection now…\n");

tick().catch((err) => {
  console.error("Fatal on first run:", err);
  process.exit(1);
});
