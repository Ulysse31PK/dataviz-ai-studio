// Pricing Claude API (à mettre à jour manuellement selon les tarifs Anthropic)
// Tarifs en USD pour 1M tokens (avril 2026)
export const CLAUDE_PRICING: Record<string, { inputPerMToken: number; outputPerMToken: number }> = {
  'claude-sonnet-4-6': { inputPerMToken: 3.0, outputPerMToken: 15.0 },
  'claude-opus-4-7': { inputPerMToken: 15.0, outputPerMToken: 75.0 },
  'claude-haiku-4-5-20251001': { inputPerMToken: 0.25, outputPerMToken: 1.25 },
};

export function estimateCost(model: string, inputTokens: number, outputTokens: number): number {
  const pricing = CLAUDE_PRICING[model] ?? CLAUDE_PRICING['claude-sonnet-4-6'];
  return (
    (inputTokens / 1_000_000) * pricing.inputPerMToken +
    (outputTokens / 1_000_000) * pricing.outputPerMToken
  );
}
