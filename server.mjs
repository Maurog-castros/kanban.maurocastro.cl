import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

// Optional server-only configuration outside the document root.
try {
  const settings = JSON.parse(
    await readFile(join(homedir(), ".kanban-engines.json"), "utf8"),
  );
  for (const [name, value] of Object.entries(settings)) {
    if (
      (name === "SMTP_PASSWORD" || /^CHAT_AGENT_\d+_(URL|MODEL|KEY)$/.test(name)) &&
      typeof value === "string"
    )
      process.env[name] ??= value;
  }
} catch (error) {
  if (error.code !== "ENOENT")
    console.error("Invalid Kanban engine configuration");
}
await import("./server.js");
