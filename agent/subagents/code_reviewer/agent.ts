import { defineAgent } from "eve";
import { reviewerReportSchema } from "#lib/review-schema";

export default defineAgent({
  description:
    "Reviews a PR diff from a code perspective: correctness, maintainability, security, architecture, and test coverage.",
  model: "anthropic/claude-sonnet-4.6",
  reasoning: "low",
  outputSchema: reviewerReportSchema,
});
