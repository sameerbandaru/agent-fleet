import { z } from "zod/v4";

export const reviewEvidenceSchema = z.object({
  lastActivityAt: z.iso.datetime({ offset: true }).nullable(),
  tokensIn: z.number().int().nonnegative(),
  tokensOut: z.number().int().nonnegative(),
  model: z.string().nullable(),
  title: z.string(),
  toolCalls: z.number().int().nonnegative(),
});

export type ReviewEvidence = z.infer<typeof reviewEvidenceSchema>;

export function reviewEvidence(session: ReviewEvidence): ReviewEvidence {
  const { lastActivityAt, tokensIn, tokensOut, model, title, toolCalls } = session;
  return { lastActivityAt, tokensIn, tokensOut, model, title, toolCalls };
}

export function matchesReviewEvidence(a: ReviewEvidence, b: ReviewEvidence) {
  return a.lastActivityAt === b.lastActivityAt &&
    a.tokensIn === b.tokensIn && a.tokensOut === b.tokensOut &&
    a.model === b.model && a.title === b.title && a.toolCalls === b.toolCalls;
}
