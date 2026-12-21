import crypto from "node:crypto";
import {cleanMp3} from "../lib/chatgpt-audio.mjs";
import {musicFileLimit} from "../../shared/site-music.mjs";
import { assertSameOrigin } from "../lib/client-auth.mjs";
import { builderDraftAssetStore, safeFileName } from "../lib/builder-assets.mjs";

const MAX_FILE_SIZE = 8 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/png","image/jpeg","image/webp","image/heic","image/heif"]);

export default async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  try {
    assertSameOrigin(req);
    const form = await req.formData();
    const file = form.get("file");
    const draftId = String(form.get("draftId") || "").trim();
    const itemId = safeFileName(String(form.get("itemId") || "asset"));

    if (!draftId || !/^[a-zA-Z0-9-]{20,80}$/.test(draftId)) {
      return Response.json({ ok:false,message:"Invalid draft ID." }, { status:400 });
    }
    if (!(file instanceof File)) {
      return Response.json({ ok:false,message:"Missing file." }, { status:400 });
    }
    const audio=file.type==="audio/mpeg";
    if (!audio&&!ALLOWED_TYPES.has(file.type)) {
      return Response.json({ ok:false,message:"Unsupported image type." }, { status:400 });
    }
    if (file.size > (audio?musicFileLimit:MAX_FILE_SIZE)) {
      return Response.json({ ok:false,message:audio?"MP3 exceeds 4 MB limit.":"Image exceeds 8 MB limit." }, { status:413 });
    }

    const key = `drafts/${draftId}/${itemId}-${crypto.randomUUID()}-${safeFileName(file.name,"image")}`;
    const source=Buffer.from(await file.arrayBuffer());
    const bytes=audio?cleanMp3(source):source;
    await builderDraftAssetStore().set(key, bytes, { metadata: {
      contentType: file.type,
      originalName: safeFileName(file.name, "image"),
      size: bytes.length,
      uploadedAt: new Date().toISOString(),
    } });

    return Response.json({
      ok:true,
      assetKey:key,
      fileName:safeFileName(file.name,"image"),
      contentType:file.type,
      size:bytes.length,
    });
  } catch (error) {
    return Response.json({ ok:false,message:error?.message || "Upload failed." }, { status:500 });
  }
};

export const config = {
  rateLimit: {
    windowLimit: 150,
    windowSize: 180,
    aggregateBy: ["ip"],
  },
};

