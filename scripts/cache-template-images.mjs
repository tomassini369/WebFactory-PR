import fs from "node:fs/promises";
import path from "node:path";
import { pageStyles } from "../shared/page-styles.mjs";

const root = process.cwd();
const source = (await Promise.all([["templateData.ts"], ["artist-genres", "genres.ts"]].map((file) => fs.readFile(path.join(root, "src", ...file), "utf8")))).join("\n");
const trades = (await Promise.all(["trades.ts", "care.ts", "build.ts", "shine.ts", "hands.ts", "front.ts", "feast.ts", "truck.ts", "city.ts", "moments.ts", "lessons.ts"].map((file) => fs.readFile(path.join(root, "src", "trade-styles", file), "utf8")))).join("\n");
const ids = [
  ...[...source.matchAll(/pexels\((\d+)/g)].map((match) => match[1]),
  // The sample pages of each trade list their photos by number, and every page style has a cover.
  ...[...trades.matchAll(/(?:items|gallery):\[([\d,]+)\]/g)].flatMap((match) => match[1].split(",")),
  ...pageStyles.map((style) => style.cover.match(/(\d+)\.jpg$/)[1]),
];
// No template shows these any more, but a business created earlier may have saved one in its catalog.
const retired = '58929 259588 439391 442150 602750 958545 1084540 1190297 1267361 1458694 1540406 3764014 3806288 5691622 5691630 6872172 7551754 7551762 8486972 8486974'.split(' ');
const uniqueIds = [...new Set([...ids, ...retired])];
const outDir = path.join(root, "assets", "template-images");
await fs.mkdir(outDir, { recursive: true });

// A dropped connection or a busy server must not fail the whole build.
async function download(id, url) {
  for (let attempt = 1; ; attempt++) {
    let failure, retry = true;
    try {
      const response = await fetch(url, { headers: { "User-Agent": "WebFactoryPR/3.0" }, signal: AbortSignal.timeout(30_000) });
      if (response.ok) return Buffer.from(await response.arrayBuffer());
      failure = new Error(`Failed to cache template image ${id}: ${response.status}`);
      retry = response.status === 429 || response.status >= 500;
    } catch (error) { failure = error; }
    if (!retry || attempt === 4) throw failure;
    console.warn(`retrying template image ${id} (${failure.cause?.code || failure.message})`);
    await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
  }
}

for (const id of uniqueIds) {
  const out = path.join(outDir, `${id}.jpg`);
  try {
    await fs.access(out);
    continue;
  } catch {}
  const url = `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=1600`;
  const bytes = await download(id, url);
  await fs.writeFile(out, bytes);
  console.log(`cached template image ${id}`);
}
