import { type NextRequest, NextResponse } from "next/server";
import { toFriendlyError } from "@/lib/errors";
import { tryGetAdmin } from "@/lib/studio-context";

export const dynamic = "force-dynamic";

type IdentityStatusFilter = "all" | "verified" | "failed" | "pending";
type IdentitySortField = "identityName" | "identityType" | "verificationStatus";
type SortDirection = "asc" | "desc";

const VALID_STATUSES = new Set<IdentityStatusFilter>(["all", "verified", "failed", "pending"]);
const VALID_SORT_FIELDS = new Set<IdentitySortField>([
  "identityName",
  "identityType",
  "verificationStatus",
]);

function parsePositiveInt(raw: string | null, fallback: number, max?: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return max ? Math.min(parsed, max) : parsed;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const page = parsePositiveInt(searchParams.get("page"), 1);
    const pageSize = parsePositiveInt(searchParams.get("pageSize"), 15, 50);
    const query = searchParams.get("q")?.trim() ?? "";

    const rawStatus = searchParams.get("status");
    const status: IdentityStatusFilter =
      rawStatus && VALID_STATUSES.has(rawStatus as IdentityStatusFilter)
        ? (rawStatus as IdentityStatusFilter)
        : "all";

    const rawSortBy = searchParams.get("sortBy");
    const sortBy: IdentitySortField =
      rawSortBy && VALID_SORT_FIELDS.has(rawSortBy as IdentitySortField)
        ? (rawSortBy as IdentitySortField)
        : "identityName";

    const rawSortDir = searchParams.get("sortDir");
    const sortDir: SortDirection = rawSortDir === "desc" ? "desc" : "asc";

    const { admin } = tryGetAdmin();
    if (!admin) {
      return NextResponse.json({
        configured: false,
        items: [],
        total: 0,
        page: 1,
        pageSize,
        totalPages: 1,
        verifiedCount: 0,
        failedCount: 0,
        pendingCount: 0,
      });
    }

    const result = await admin.system.listSesIdentitiesPage({
      page,
      pageSize,
      query: query || undefined,
      status,
      sortBy,
      sortDir,
    });

    return NextResponse.json({
      configured: true,
      items: result.items,
      total: result.total,
      page: result.page,
      pageSize: result.pageSize,
      totalPages: result.totalPages,
      verifiedCount: result.verifiedCount,
      failedCount: result.failedCount,
      pendingCount: result.pendingCount,
    });
  } catch (err) {
    const friendly = toFriendlyError(err, "load SES email identities");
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
