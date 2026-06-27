import { defineAgent } from "eve";
import { reviewerReportSchema } from "#lib/review-schema";

export default defineAgent({
  description:
    "Reviews a PR diff from a product perspective: user impact, UX, copy, scope, and product risk.",
  model: "anthropic/claude-sonnet-4.6",
  reasoning: "low",
  outputSchema: reviewerReportSchema,
});
