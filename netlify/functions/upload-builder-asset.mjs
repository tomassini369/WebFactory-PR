import crypto from "node:crypto";
import {prepareBuilderMedia} from "../lib/builder-media.mjs";
import { assertSameOrigin } from "../lib/client-auth.mjs";
import { builderDraftAssetStore, safeFileName } from "../lib/builder-assets.mjs";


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
    const bytes=await prepareBuilderMedia(file);
    const key = `drafts/${draftId}/${itemId}-${crypto.randomUUID()}-${safeFileName(file.name,"image")}`;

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
    return Response.json({ ok:false,message:error?.message || "Upload failed." }, { status:error?.status===400||error?.status===413?error.status:500 });
  }
};

export const config = {
  rateLimit: {
    windowLimit: 150,
    windowSize: 180,
    aggregateBy: ["ip"],
  },
};

