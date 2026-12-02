import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { bookingSlips } from "@/db/schema";
import { eq } from "drizzle-orm";
import { sql } from "drizzle-orm";

/**
 * Public read of a shared booking slip by its unguessable share token.
 *
 * Deliberately returns only presentation data (teams, markets, odds, totals) and
 * never the user's identity, email, wallet balance or slip id — a shared slip is
 * meant to be forwardable without leaking the account behind it.
 */

let initialized = false;

async function ensureSchema() {
  if (initialized) return;
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS scraypr_booking_slips (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL DEFAULT 1,
      reference TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL DEFAULT 'My Booking Slip',
      selections TEXT NOT NULL,
      total_odds TEXT NOT NULL,
      stake INTEGER NOT NULL DEFAULT 100,
      potential_return TEXT NOT NULL DEFAULT '0',
      combined_probability TEXT NOT NULL DEFAULT '0',
      risk_band TEXT NOT NULL DEFAULT 'Moderate',
      selection_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'draft',
      share_token TEXT NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
  `);
  initialized = true;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    await ensureSchema();
    const { token } = await params;
    if (!token || token.length < 6) {
      return NextResponse.json(
        { status: "error", message: "Invalid share link." },
        { status: 400 }
      );
    }

    const [row] = await db
      .select()
      .from(bookingSlips)
      .where(eq(bookingSlips.shareToken, token))
      .limit(1);

    if (!row) {
      return NextResponse.json(
        { status: "error", message: "This shared slip no longer exists." },
        { status: 404 }
      );
    }

    let selections: unknown[] = [];
    try {
      selections = JSON.parse(row.selections);
    } catch {
      selections = [];
    }

    return NextResponse.json({
      status: "ok",
      slip: {
        reference: row.reference,
        title: row.title,
        selections,
        totalOdds: Number(row.totalOdds) || 0,
        stake: row.stake,
        potentialReturn: Number(row.potentialReturn) || 0,
        combinedProbability: Number(row.combinedProbability) || 0,
        riskBand: row.riskBand,
        selectionCount: row.selectionCount,
        createdAt: row.createdAt,
      },
    });
  } catch (error) {
    console.error("Error in GET /api/shared-slip:", error);
    return NextResponse.json(
      { status: "error", message: "Failed to load shared slip" },
      { status: 500 }
    );
  }
}
