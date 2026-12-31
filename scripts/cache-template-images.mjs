import fs from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const source = await fs.readFile(path.join(root, "src", "templateData.ts"), "utf8");
const ids = [...source.matchAll(/pexels\((\d+)/g)].map((match) => match[1]);
const uniqueIds = [...new Set(ids)];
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
