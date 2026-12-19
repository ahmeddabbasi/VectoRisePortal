import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = join(process.cwd(), ".next", "static", "chunks");
const budgetBytes = 450 * 1024;

function walk(dir, files = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, files);
    else if (name.endsWith(".js")) files.push(path);
  }
  return files;
}

const files = walk(root).map((path) => ({ path, bytes: statSync(path).size })).sort((a, b) => b.bytes - a.bytes);
const over = files.filter((file) => file.bytes > budgetBytes);
for (const file of files.slice(0, 8)) {
  console.log(`${Math.round(file.bytes / 1024)} KB ${file.path}`);
}
if (over.length) {
  console.error(`Bundle budget ${budgetBytes} bytes exceeded by ${over.length} chunk(s).`);
  process.exit(1);
}
console.log(`Bundle budget ok. Largest chunk ${files[0]?.bytes || 0} bytes.`);
