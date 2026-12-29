import { NextResponse } from "next/server";
import { z } from "zod";
import { tryGetAdmin } from "@/lib/studio-context";

export const dynamic = "force-dynamic";

const patchSubscriberSchema = z.object({
  firstName: z.string().optional(),
  attributes: z.record(z.string(), z.unknown()).optional(),
  tags: z.array(z.string()).optional(),
});

const postActionSchema = z.object({
  action: z.enum(["unsubscribe", "resubscribe"]),
  skipTransactional: z.boolean().optional(),
});

export async function GET(_request: Request, context: { params: Promise<{ email: string }> }) {
  const { admin, error } = tryGetAdmin();
  if (!admin) {
    return NextResponse.json({ error: error ?? "AWS stack is not configured." }, { status: 400 });
  }

  const { email: rawEmail } = await context.params;
  const email = decodeURIComponent(rawEmail).trim().toLowerCase();

  try {
    const [detail, events] = await Promise.all([
      admin.subscribers.get(email),
      admin.engagement.getSubscriberEvents(email, { limit: 50 }),
    ]);

    if (!detail.profile) {
      return NextResponse.json({ error: `Subscriber "${email}" not found.` }, { status: 404 });
    }

    return NextResponse.json({ detail, events });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to load subscriber.",
      },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ email: string }> }) {
  const { admin, error } = tryGetAdmin();
  if (!admin) {
    return NextResponse.json({ error: error ?? "AWS stack is not configured." }, { status: 400 });
  }

  const { email: rawEmail } = await context.params;
  const email = decodeURIComponent(rawEmail).trim().toLowerCase();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = patchSubscriberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid update payload." },
      { status: 400 },
    );
  }

  const { firstName, attributes, tags } = parsed.data;

  try {
    const attrUpdates: Record<string, unknown> = {};
    if (firstName !== undefined) {
      attrUpdates.firstName = firstName.trim();
    }
    if (attributes) {
      for (const [key, value] of Object.entries(attributes)) {
        if (key === "tags") continue;
        attrUpdates[key] = value;
      }
    }

    if (Object.keys(attrUpdates).length > 0) {
      await admin.subscribers.update(email, attrUpdates);
    }

    if (tags !== undefined) {
      await admin.tags.syncDirect(email, tags);
    }

    const [detail, events] = await Promise.all([
      admin.subscribers.get(email),
      admin.engagement.getSubscriberEvents(email, { limit: 50 }),
    ]);

    return NextResponse.json({ updated: true, detail, events });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to update subscriber.",
      },
      { status: 500 },
    );
  }
}

export async function POST(request: Request, context: { params: Promise<{ email: string }> }) {
  const { admin, error } = tryGetAdmin();
  if (!admin) {
    return NextResponse.json({ error: error ?? "AWS stack is not configured." }, { status: 400 });
  }

  const { email: rawEmail } = await context.params;
  const email = decodeURIComponent(rawEmail).trim().toLowerCase();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = postActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Action must be 'unsubscribe' or 'resubscribe'." },
      { status: 400 },
    );
  }

  try {
    if (parsed.data.action === "unsubscribe") {
      const result = await admin.subscribers.unsubscribe(
        email,
        parsed.data.skipTransactional ?? true,
      );
      return NextResponse.json(result);
    }

    const result = await admin.subscribers.resubscribe(email);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to update subscription status.",
      },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ email: string }> }) {
  const { admin, error } = tryGetAdmin();
  if (!admin) {
    return NextResponse.json({ error: error ?? "AWS stack is not configured." }, { status: 400 });
  }

  const { email: rawEmail } = await context.params;
  const email = decodeURIComponent(rawEmail).trim().toLowerCase();

  try {
    const result = await admin.subscribers.delete(email);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to delete subscriber.",
      },
      { status: 500 },
    );
  }
}
