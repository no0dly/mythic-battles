import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC_OBJECT_PATH = "/storage/v1/object/public/";
const THUMB_QUALITY = 72;
const PREVIEW_QUALITY = 78;
const CARD_THUMB_WIDTH = 400;
const CARD_PREVIEW_WIDTH = 900;
const MAP_THUMB_WIDTH = 800;
const CONCURRENCY = 6;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    "Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY before generating thumbnails.",
  );
}

const fetchRows = async (table, select) => {
  const response = await fetch(
    `${supabaseUrl.replace(/\/+$/, "")}/rest/v1/${table}?select=${select}`,
    {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
      },
    },
  );

  if (!response.ok) {
    throw new Error(`Failed to fetch ${table}: ${response.status}`);
  }

  return response.json();
};

const getStoragePath = (imageUrl) => {
  const url = new URL(imageUrl);
  if (!url.pathname.startsWith(PUBLIC_OBJECT_PATH)) {
    throw new Error(`Unexpected image URL: ${imageUrl}`);
  }
  return decodeURIComponent(url.pathname.slice(PUBLIC_OBJECT_PATH.length));
};

const runFfmpeg = (inputPath, outputPath, width, quality) =>
  new Promise((resolve, reject) => {
    const child = spawn(
      "ffmpeg",
      [
        "-y",
        "-i",
        inputPath,
        "-vf",
        `scale='min(${width},iw)':-1`,
        "-c:v",
        "libwebp",
        "-quality",
        String(quality),
        outputPath,
      ],
      { stdio: "ignore" },
    );

    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`ffmpeg exited with ${code} for ${inputPath}`));
    });
  });

const downloadToFile = async (imageUrl, filePath) => {
  const response = await fetch(imageUrl);
  if (!response.ok) {
    throw new Error(`Failed to download ${imageUrl}: ${response.status}`);
  }
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, Buffer.from(await response.arrayBuffer()));
};

const outputPathFor = (variant, storagePath) =>
  join(ROOT, "public", "thumbs", variant, `${storagePath}.webp`);

const generateVariant = async ({
  storagePath,
  variant,
  width,
  quality,
  downloadPath,
}) => {
  const outputPath = outputPathFor(variant, storagePath);
  await mkdir(dirname(outputPath), { recursive: true });
  await runFfmpeg(downloadPath, outputPath, width, quality);
};

const generateForImage = async (imageUrl, kind) => {
  const storagePath = getStoragePath(imageUrl);
  const downloadPath = join("/tmp/mythic-image-src", storagePath);
  await downloadToFile(imageUrl, downloadPath);

  if (kind === "map") {
    await generateVariant({
      storagePath,
      variant: "thumb",
      width: MAP_THUMB_WIDTH,
      quality: THUMB_QUALITY,
      downloadPath,
    });
    return;
  }

  await generateVariant({
    storagePath,
    variant: "thumb",
    width: CARD_THUMB_WIDTH,
    quality: THUMB_QUALITY,
    downloadPath,
  });
  await generateVariant({
    storagePath,
    variant: "preview",
    width: CARD_PREVIEW_WIDTH,
    quality: PREVIEW_QUALITY,
    downloadPath,
  });
};

const runPool = async (items, worker, concurrency) => {
  let index = 0;
  const runners = Array.from({ length: concurrency }, async () => {
    while (index < items.length) {
      const current = index;
      index += 1;
      await worker(items[current]);
    }
  });
  await Promise.all(runners);
};

const cards = await fetchRows("cards", "image_url");
const maps = await fetchRows("maps", "image_url");
const jobs = [
  ...cards
    .filter((card) => card.image_url)
    .map((card) => ({ imageUrl: card.image_url, kind: "card" })),
  ...maps
    .filter((map) => map.image_url)
    .map((map) => ({ imageUrl: map.image_url, kind: "map" })),
];

await runPool(jobs, (job) => generateForImage(job.imageUrl, job.kind), CONCURRENCY);
console.log(`Generated thumbnails for ${jobs.length} images.`);
