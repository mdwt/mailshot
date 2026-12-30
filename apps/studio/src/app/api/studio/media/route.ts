import { NextResponse } from "next/server";
import { errorJson } from "@/lib/api-helpers";
import { tryGetAdmin } from "@/lib/studio-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

type AllowedImageMime = "image/png" | "image/jpeg" | "image/webp" | "image/gif";

function detectImageMimeType(bytes: Uint8Array): AllowedImageMime | null {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return "image/gif";
  }

  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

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

  const claimedType = file.type.trim().toLowerCase();
  if (!ALLOWED_TYPES.has(claimedType)) {
    return NextResponse.json(
      {
        title: "Unsupported file type",
        error: "Only PNG, JPEG, WebP, and GIF images can be attached.",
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
    const detectedType = detectImageMimeType(bytes);
    if (!detectedType || detectedType !== claimedType) {
      return NextResponse.json(
        {
          title: "Invalid image file",
          error: "The uploaded file contents do not match a valid PNG, JPEG, WebP, or GIF image.",
        },
        { status: 400 },
      );
    }

    const mediaType = detectedType;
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
    return errorJson(err, "upload the image", 500);
  }
}
