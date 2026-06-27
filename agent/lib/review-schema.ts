import { z } from "zod";

export const sourceTypeSchema = z.enum(["github_pr_url", "pasted_diff"]);

export const reviewInputSchema = z.object({
  sourceType: sourceTypeSchema,
  source: z.string().min(1),
  reviewGoal: z.string().optional(),
});

export const severitySchema = z.enum(["blocker", "major", "minor", "nit"]);
export const categorySchema = z.enum(["product", "code", "qa"]);

export const reviewerFindingSchema = z.object({
  severity: severitySchema,
  category: categorySchema,
  title: z.string().min(1),
  details: z.string().min(1),
  recommendation: z.string().min(1),
  fileHint: z.string().optional(),
});

export const reviewerReportSchema = z.object({
  reviewer: z.enum(["product", "code", "qa"]),
  summary: z.string().min(1),
  findings: z.array(reviewerFindingSchema),
  confidence: z.enum(["low", "medium", "high"]),
});

export const finalReviewSchema = z.object({
  verdict: z.enum(["approve", "approve_with_notes", "request_changes"]),
  summary: z.string().min(1),
  blockers: z.array(reviewerFindingSchema),
  notableRisks: z.array(reviewerFindingSchema),
  suggestedFollowUps: z.array(z.string()),
  qaNotes: z.array(z.string()),
  slackMessage: z.string().min(1),
});

export const slackReviewMessageSchema = z.object({
  prTitle: z.string().optional(),
  sourceUrl: z.string().optional(),
  finalReview: finalReviewSchema,
  channelId: z.string().optional(),
});

export type ReviewInput = z.infer<typeof reviewInputSchema>;
export type ReviewerReport = z.infer<typeof reviewerReportSchema>;
export type FinalReview = z.infer<typeof finalReviewSchema>;
export type SlackReviewMessage = z.infer<typeof slackReviewMessageSchema>;

export function reviewerOutputInstructions(reviewer: ReviewerReport["reviewer"]): string {
  return [
    `Return only a structured ${reviewer} reviewer report.`,
    "Use severity values: blocker, major, minor, nit.",
    "Every finding needs a concrete recommendation.",
    "Prefer 0-5 high-signal findings over broad commentary.",
    "Use confidence low, medium, or high.",
  ].join("\n");
}
