// Central registry — Hacker News + Reddit only.
import hackernews from "./platforms/hackernews.js";
import reddit     from "./platforms/reddit.js";

export const platforms = [hackernews, reddit];

export function getPlatform(id) {
  return platforms.find((p) => p.id === id);
}

export function platformMeta() {
  return platforms.map((p) => ({
    id:      p.id,
    label:   p.label,
    color:   p.color,
    enabled: p.enabled(),
  }));
}
