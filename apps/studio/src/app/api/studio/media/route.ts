import { NextResponse } from "next/server";
import { toFriendlyError } from "@/lib/errors";
import { tryGetAdmin } from "@/lib/studio-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/svg+xml",
]);

export async function POST(request: Request) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      {
        title: "Invalid upload",
        error: "We couldn't read the uploaded file. Please try selecting it again.",
      },
      { status: 400 },
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      {
        title: "No file received",
        error: "Choose an image or GIF file to attach.",
      },
      { status: 400 },
    );
  }

  const mediaType = file.type || "image/png";
  if (!ALLOWED_TYPES.has(mediaType)) {
    return NextResponse.json(
      {
        title: "Unsupported file type",
        error: "Only PNG, JPEG, WebP, GIF, and SVG images can be attached.",
      },
      { status: 400 },
    );
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      {
        title: "File too large",
        error: "Keep email images and GIFs under 5 MB so they load fast in inboxes.",
      },
      { status: 400 },
    );
  }

  try {
    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    const dataUrl = `data:${mediaType};base64,${Buffer.from(bytes).toString("base64")}`;
    const kind: "gif" | "image" = mediaType === "image/gif" ? "gif" : "image";

    const { admin } = tryGetAdmin();
    if (admin) {
      try {
        const uploaded = await admin.templates.uploadMedia({
          filename: file.name,
          contentType: mediaType,
          body: bytes,
        });
        return NextResponse.json({
          name: file.name,
          url: uploaded.url,
          previewUrl: dataUrl,
          key: uploaded.key,
          mediaType,
          kind,
          hosted: true,
        });
      } catch {
        // Fall back to inline data URL for AI vision & preview if S3 upload isn't permitted
      }
    }

    return NextResponse.json({
      name: file.name,
      url: dataUrl,
      previewUrl: dataUrl,
      mediaType,
      kind,
      hosted: false,
    });
  } catch (err) {
    const friendly = toFriendlyError(err, "upload the image");
    return NextResponse.json(
      {
        title: friendly.title,
        error: friendly.message,
        action: friendly.action,
      },
      { status: 500 },
    );
  }
}
