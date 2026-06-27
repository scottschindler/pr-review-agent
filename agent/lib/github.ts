const GITHUB_PR_URL =
  /^https:\/\/github\.com\/([^/\s]+)\/([^/\s]+)\/pull\/(\d+)(?:[/?#].*)?$/i;

export interface NormalizedReviewSource {
  readonly sourceType: "github_pr_url" | "pasted_diff";
  readonly sourceUrl?: string;
  readonly diff: string;
  readonly label: string;
}

export function parseGitHubPullRequestUrl(value: string) {
  const match = value.trim().match(GITHUB_PR_URL);
  if (!match) return null;

  const [, owner, repo, number] = match;
  if (!owner || !repo || !number) return null;

  return {
    owner,
    repo,
    number,
    url: `https://github.com/${owner}/${repo}/pull/${number}`,
    diffUrl: `https://github.com/${owner}/${repo}/pull/${number}.diff`,
  };
}

export async function normalizeReviewSource(input: {
  readonly sourceType: "github_pr_url" | "pasted_diff";
  readonly source: string;
}): Promise<NormalizedReviewSource> {
  if (input.sourceType === "pasted_diff") {
    return {
      sourceType: "pasted_diff",
      diff: input.source.trim(),
      label: "Pasted diff",
    };
  }

  const parsed = parseGitHubPullRequestUrl(input.source);
  if (!parsed) {
    throw new Error("Expected a public GitHub pull request URL like https://github.com/owner/repo/pull/123.");
  }

  const headers: HeadersInit = {
    accept: "text/plain",
    "user-agent": "pr-review-agent",
  };

  if (process.env.GITHUB_TOKEN) {
    headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  const response = await fetch(parsed.diffUrl, { headers });
  if (!response.ok) {
    throw new Error(`GitHub diff fetch failed with ${response.status} ${response.statusText}.`);
  }

  const diff = await response.text();
  if (!diff.trim()) {
    throw new Error("GitHub returned an empty diff for this pull request.");
  }

  return {
    sourceType: "github_pr_url",
    sourceUrl: parsed.url,
    diff,
    label: `${parsed.owner}/${parsed.repo}#${parsed.number}`,
  };
}

export function truncateDiff(diff: string, maxChars = 48_000): string {
  if (diff.length <= maxChars) return diff;

  return `${diff.slice(0, maxChars)}\n\n[Diff truncated after ${maxChars} characters for review.]`;
}

export function buildReviewPrompt(input: {
  readonly sourceType: "github_pr_url" | "pasted_diff";
  readonly source: string;
  readonly reviewGoal?: string;
}): string {
  const goal = input.reviewGoal?.trim()
    ? `\nReview goal: ${input.reviewGoal.trim()}\n`
    : "\nReview goal: general PR readiness review.\n";

  if (input.sourceType === "github_pr_url") {
    return [
      "Review this GitHub pull request with the PR Reviewer Council.",
      goal,
      `GitHub PR URL: ${input.source.trim()}`,
      "",
      "Fetch the public .diff, run the product, code, and QA reviewers, synthesize a final review, then draft a Slack notification for approval.",
    ].join("\n");
  }

  return [
    "Review this pasted diff with the PR Reviewer Council.",
    goal,
    "Diff:",
    "```diff",
    input.source.trim(),
    "```",
    "",
    "Run the product, code, and QA reviewers, synthesize a final review, then draft a Slack notification for approval.",
  ].join("\n");
}
