/**
 * Sportykit — bookmaker integration boundary.
 *
 * LEGACY STUB — kept only because /api/booking-slips still returns it and an older
 * client may read it; no screen displays it any more.
 *
 * The live SportyBet integration (real prices, real shareable booking codes) is in
 * `src/lib/sportybet.ts` and is what the app uses. The entries below describe
 * OTHER operators for which no partner integration exists.
 *
 * For those operators:
 *   - We do NOT generate booking codes.
 *   - We do NOT invent random codes and present them as redeemable anywhere.
 *   - We DO model, truthfully, what a future integration would look like, so the
 *     slip UI can show per-bookmaker availability instead of hiding the gap.
 *
 * To wire a real operator later, implement `BookmakerAdapter` and register it in
 * `BOOKMAKER_ADAPTERS`. Nothing else in the app needs to change: the UI already
 * renders `status`, `statusDetail` and `bookingCode` from this registry.
 */

export type BookmakerStatus =
  | "not_connected" // operator known to us, but no API credentials/integration
  | "not_supported"; // operator deliberately out of scope

export interface BookmakerAdapter {
  id: string;
  name: string;
  /** Markets this operator's slip syntax would need to express. */
  supportedMarkets: string[];
  status: BookmakerStatus;
  /** Shown directly to the user. Must be truthful about the missing link. */
  statusDetail: string;
  /** Present only for a genuinely wired integration. */
  generateBookingCode?: (payload: {
    selections: { matchId: string; market: string; odds: number }[];
    stake: number;
    totalOdds: number;
  }) => Promise<{ code: string; shareUrl?: string }>;
}

/**
 * The operators Sportykit users most commonly ask for. Each is listed with an
 * honest `not_connected` status because the project has no credentials for them
 * — listing them is not a claim that they work.
 */
export const BOOKMAKER_ADAPTERS: BookmakerAdapter[] = [
  {
    id: "bet9ja",
    name: "Bet9ja",
    supportedMarkets: ["1X2", "Over/Under", "BTTS"],
    status: "not_connected",
    statusDetail:
      "No Bet9ja partner API is configured for this Sportykit deployment, so booking codes cannot be issued.",
  },
  {
    id: "sportybet",
    name: "SportyBet",
    supportedMarkets: ["1X2", "Over/Under", "BTTS"],
    status: "not_connected",
    statusDetail:
      "No SportyBet partner API is configured for this Sportykit deployment, so booking codes cannot be issued.",
  },
  {
    id: "betway",
    name: "Betway",
    supportedMarkets: ["1X2", "Over/Under", "BTTS"],
    status: "not_connected",
    statusDetail:
      "No Betway partner API is configured for this Sportykit deployment, so booking codes cannot be issued.",
  },
];

export function bookmakerById(id: string): BookmakerAdapter | undefined {
  return BOOKMAKER_ADAPTERS.find((b) => b.id === id);
}

/** True only when at least one operator is genuinely wired for code generation. */
export function hasBookingCodeIntegration(): boolean {
  return BOOKMAKER_ADAPTERS.some(
    (b) => b.status !== "not_connected" && typeof b.generateBookingCode === "function"
  );
}

/** Public, serialisable view of integration availability for the UI. */
export function integrationStatus() {
  return {
    available: hasBookingCodeIntegration(),
    bookmakers: BOOKMAKER_ADAPTERS.map((b) => ({
      id: b.id,
      name: b.name,
      status: b.status,
      statusDetail: b.statusDetail,
      supportedMarkets: b.supportedMarkets,
      canGenerateCode: typeof b.generateBookingCode === "function",
    })),
    explanation:
      "Sportykit does not currently hold a bookmaker partner integration, so genuine booking codes cannot be generated. Slips can still be built, analysed, saved and shared.",
  };
}

/**
 * Generate a booking code via a wired adapter. Throws when no integration is
 * available — callers surface that to the user as a limitation, never as a
 * fabricated success.
 */
export async function generateBookingCode(
  bookmakerId: string,
  payload: {
    selections: { matchId: string; market: string; odds: number }[];
    stake: number;
    totalOdds: number;
  }
): Promise<{ code: string; shareUrl?: string }> {
  const adapter = bookmakerById(bookmakerId);
  if (!adapter) {
    throw new Error(`Unknown bookmaker "${bookmakerId}".`);
  }
  if (!adapter.generateBookingCode) {
    throw new Error(
      `${adapter.name} integration is not connected in this deployment.`
    );
  }
  if (payload.selections.length === 0) {
    throw new Error("Cannot generate a booking code for an empty slip.");
  }
  return adapter.generateBookingCode(payload);
}
