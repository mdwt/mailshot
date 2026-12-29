import { NextResponse } from "next/server";
import { z } from "zod";
import { toFriendlyError } from "@/lib/errors";
import { tryGetAdmin } from "@/lib/studio-context";

export const dynamic = "force-dynamic";

const PROTECTED_KEYS = new Set([
  "PK",
  "SK",
  "email",
  "unsubscribed",
  "suppressed",
  "createdAt",
  "updatedAt",
  "tags",
]);

const patchSubscriberSchema = z.object({
  firstName: z.string().optional(),
  attributes: z.record(z.string(), z.unknown()).optional(),
  removedAttributes: z.array(z.string()).optional(),
  tags: z.array(z.string()).optional(),
});

const postActionSchema = z.object({
  action: z.enum(["unsubscribe", "resubscribe"]),
  skipTransactional: z.boolean().optional(),
});

function decodeEmailParam(rawEmail: string): string {
  try {
    return decodeURIComponent(rawEmail).trim().toLowerCase();
  } catch {
    return rawEmail.trim().toLowerCase();
  }
}

export async function GET(_request: Request, context: { params: Promise<{ email: string }> }) {
  const { admin, error } = tryGetAdmin();
  if (!admin) {
    return NextResponse.json(
      {
        title: "AWS stack not configured",
        error: error ?? "Connect your AWS stack in Settings to view subscriber profiles.",
        action: "Open Settings to configure your stack.",
      },
      { status: 400 },
    );
  }

  const { email: rawEmail } = await context.params;
  const email = decodeEmailParam(rawEmail);

  try {
    const [detail, allTags] = await Promise.all([
      admin.subscribers.get(email),
      admin.tags.listAll().catch(() => []),
    ]);

    if (!detail.profile) {
      return NextResponse.json(
        {
          title: "Subscriber not found",
          error: `No subscriber profile was found for ${email}.`,
          action: "Check the email address or return to the subscriber directory.",
        },
        { status: 404 },
      );
    }

    return NextResponse.json({
      profile: detail.profile,
      executions: detail.executions,
      suppression: detail.suppression,
      allTags,
    });
  } catch (err) {
    const friendly = toFriendlyError(err, "load this subscriber profile");
    return NextResponse.json(
      {
        error: friendly.message,
        title: friendly.title,
        action: friendly.action,
      },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ email: string }> }) {
  const { admin, error } = tryGetAdmin();
  if (!admin) {
    return NextResponse.json(
      {
        title: "AWS stack not configured",
        error: error ?? "Connect your AWS stack in Settings to update subscribers.",
        action: "Open Settings to configure your stack.",
      },
      { status: 400 },
    );
  }

  const { email: rawEmail } = await context.params;
  const email = decodeEmailParam(rawEmail);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        title: "Invalid request",
        error: "The update payload could not be read.",
      },
      { status: 400 },
    );
  }

  const parsed = patchSubscriberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        title: "Check subscriber details",
        error: parsed.error.issues[0]?.message ?? "One or more fields are invalid.",
      },
      { status: 400 },
    );
  }

  const { firstName, attributes, removedAttributes, tags } = parsed.data;

  try {
    const attrUpdates: Record<string, unknown> = {};
    if (firstName !== undefined) {
      attrUpdates.firstName = firstName.trim();
    }
    if (removedAttributes) {
      for (const key of removedAttributes) {
        if (!key || PROTECTED_KEYS.has(key) || key === "firstName") continue;
        attrUpdates[key] = null;
      }
    }
    if (attributes) {
      for (const [key, value] of Object.entries(attributes)) {
        if (!key || PROTECTED_KEYS.has(key) || value === undefined) continue;
        attrUpdates[key] = value;
      }
    }

    if (Object.keys(attrUpdates).length > 0) {
      await admin.subscribers.update(email, attrUpdates);
    }

    if (tags !== undefined) {
      await admin.tags.syncDirect(email, tags);
    }

    const detail = await admin.subscribers.get(email);

    return NextResponse.json({
      updated: true,
      profile: detail.profile,
      executions: detail.executions,
      suppression: detail.suppression,
    });
  } catch (err) {
    const friendly = toFriendlyError(err, "update this subscriber");
    return NextResponse.json(
      {
        error: friendly.message,
        title: friendly.title,
        action: friendly.action,
      },
      { status: 500 },
    );
  }
}

export async function POST(request: Request, context: { params: Promise<{ email: string }> }) {
  const { admin, error } = tryGetAdmin();
  if (!admin) {
    return NextResponse.json(
      {
        title: "AWS stack not configured",
        error: error ?? "Connect your AWS stack in Settings to update subscription status.",
        action: "Open Settings to configure your stack.",
      },
      { status: 400 },
    );
  }

  const { email: rawEmail } = await context.params;
  const email = decodeEmailParam(rawEmail);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        title: "Invalid request",
        error: "The requested action could not be read.",
      },
      { status: 400 },
    );
  }

  const parsed = postActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        title: "Invalid action",
        error: "Choose either unsubscribe or resubscribe.",
      },
      { status: 400 },
    );
  }

  try {
    if (parsed.data.action === "unsubscribe") {
      const result = await admin.subscribers.unsubscribe(
        email,
        parsed.data.skipTransactional ?? true,
      );
      const detail = await admin.subscribers.get(email);
      return NextResponse.json({
        ...result,
        profile: detail.profile,
        executions: detail.executions,
        suppression: detail.suppression,
      });
    }

    const result = await admin.subscribers.resubscribe(email);
    const detail = await admin.subscribers.get(email);
    return NextResponse.json({
      ...result,
      profile: detail.profile,
      executions: detail.executions,
      suppression: detail.suppression,
    });
  } catch (err) {
    const friendly = toFriendlyError(err, "update subscription status");
    return NextResponse.json(
      {
        error: friendly.message,
        title: friendly.title,
        action: friendly.action,
      },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ email: string }> }) {
  const { admin, error } = tryGetAdmin();
  if (!admin) {
    return NextResponse.json(
      {
        title: "AWS stack not configured",
        error: error ?? "Connect your AWS stack in Settings to delete subscribers.",
        action: "Open Settings to configure your stack.",
      },
      { status: 400 },
    );
  }

  const { email: rawEmail } = await context.params;
  const email = decodeEmailParam(rawEmail);

  try {
    const result = await admin.subscribers.delete(email);
    return NextResponse.json(result);
  } catch (err) {
    const friendly = toFriendlyError(err, "delete this subscriber");
    return NextResponse.json(
      {
        error: friendly.message,
        title: friendly.title,
        action: friendly.action,
      },
      { status: 500 },
    );
  }
}
