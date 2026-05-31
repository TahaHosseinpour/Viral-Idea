// Shared Redis client. Connects lazily and returns a single instance.
import { createClient } from "redis";

let client;

export async function getRedis() {
  if (client) return client;
  client = createClient({ url: process.env.REDIS_URL || "redis://localhost:6379" });
  client.on("error", (err) => console.error("[redis] error:", err.message));
  await client.connect();
  return client;
}

export async function closeRedis() {
  if (client) {
    await client.quit();
    client = undefined;
  }
}
