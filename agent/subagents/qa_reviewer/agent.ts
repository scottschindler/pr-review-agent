import { defineAgent } from "eve";
import { reviewerReportSchema } from "#lib/review-schema";

export default defineAgent({
  description:
    "Reviews a PR diff from a QA perspective: edge cases, regression paths, manual checks, and acceptance criteria.",
  model: "anthropic/claude-sonnet-4.6",
  reasoning: "low",
  outputSchema: reviewerReportSchema,
});
