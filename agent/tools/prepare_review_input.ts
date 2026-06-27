import { defineTool } from "eve/tools";
import { z } from "zod";
import { normalizeReviewSource, truncateDiff } from "#lib/github";
import { reviewInputSchema } from "#lib/review-schema";

export default defineTool({
  description:
    "Normalize a PR review request. Fetches the public .diff for GitHub PR URLs or returns the pasted diff.",
  inputSchema: reviewInputSchema,
  outputSchema: z.object({
    sourceType: z.enum(["github_pr_url", "pasted_diff"]),
    sourceUrl: z.string().optional(),
    label: z.string(),
    reviewGoal: z.string().optional(),
    diff: z.string(),
    diffCharCount: z.number(),
    truncated: z.boolean(),
  }),
  async execute(input) {
    const normalized = await normalizeReviewSource(input);
    const diff = truncateDiff(normalized.diff);

    return {
      sourceType: normalized.sourceType,
      sourceUrl: normalized.sourceUrl,
      label: normalized.label,
      reviewGoal: input.reviewGoal,
      diff,
      diffCharCount: normalized.diff.length,
      truncated: diff.length !== normalized.diff.length,
    };
  },
});
