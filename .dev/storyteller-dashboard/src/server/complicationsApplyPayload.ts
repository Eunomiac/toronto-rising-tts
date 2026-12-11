/**
 * Shape the GlobalDashboardComplicationsApply argument from a companion host-result.
 * postGame.notice stays Dashboard-only (ST alerts); it is stripped before Lua.
 */

export type ComplicationsHostResult = {
  readonly target: {
    readonly color: string;
    readonly rollId: string;
    readonly rollType: string;
    readonly playerLabel: string;
    readonly margin: number;
  };
  readonly finalTotal: number;
  readonly adjustedMargin: number;
  readonly effectsOnly?: boolean;
  readonly queue: readonly { readonly postGame?: { readonly notice?: string }; [key: string]: unknown }[];
};

export function buildComplicationsApplyPayload(
  finished: ComplicationsHostResult,
  roomId: string,
): {
  readonly payload: Record<string, unknown>;
  readonly notices: readonly string[];
} {
  const notices = finished.effectsOnly
    ? []
    : finished.queue.flatMap(({ postGame }) => (postGame?.notice ? [postGame.notice] : []));
  const payload = {
    ...finished.target,
    finalTotal: finished.finalTotal,
    appliedDelta: finished.adjustedMargin - finished.target.margin,
    roomId,
    effectsOnly: finished.effectsOnly === true,
    queue: finished.queue.map(({ postGame: _private, ...item }) => item),
  };
  return { payload, notices };
}
