import { getToken } from "@vercel/connect";
import { connectSlackCredentials } from "@vercel/connect/eve";
import { defineChannel, POST } from "eve/channels";

type GitHubReviewState = {
  owner: string;
  repo: string;
  repositoryFullName: string;
  issueNumber: number;
  pullRequestNumber: number | null;
  commentId?: number;
  headSha?: string | null;
  sourceUrl?: string;
  slackDelivered?: boolean;
  slackDeliveryStatus?: "not_requested" | "sent" | "failed";
  slackTs?: string;
};

type GitHubSender = {
  id?: number;
  login?: string;
  type?: string;
};

type GitHubWebhookPayload = {
  action?: string;
  comment?: {
    body?: string;
    id?: number;
    user?: GitHubSender;
  };
  issue?: {
    number?: number;
    pull_request?: unknown;
  };
  pull_request?: {
    body?: string | null;
    draft?: boolean;
    head?: {
      ref?: string;
      sha?: string;
    };
    html_url?: string;
    number?: number;
    title?: string;
    user?: GitHubSender;
  };
  repository?: {
    full_name?: string;
    name?: string;
    owner?: {
      login?: string;
    };
  };
  sender?: GitHubSender;
};

type PullRequestFile = {
  filename: string;
  patch?: string;
  status?: string;
};

const botName = process.env.GITHUB_APP_SLUG || "pr-review-agent-dash";
const connectUid = process.env.GITHUB_CONNECT_UID || "github/pr-review-agent";
const slackConnectUid = process.env.SLACK_CONNECT_UID;
const slackTargetChannelId = process.env.SLACK_TARGET_CHANNEL_ID;
const initialState: GitHubReviewState = {
  owner: "",
  repo: "",
  repositoryFullName: "",
  issueNumber: 0,
  pullRequestNumber: null,
  slackDeliveryStatus: "not_requested",
};
const reviewablePullRequestActions = new Set(["opened", "reopened", "ready_for_review", "synchronize"]);

function parsePayload(body: string, contentType: string | null): GitHubWebhookPayload | null {
  try {
    if (contentType?.includes("application/x-www-form-urlencoded")) {
      const payload = new URLSearchParams(body).get("payload");
      return payload ? (JSON.parse(payload) as GitHubWebhookPayload) : null;
    }

    return JSON.parse(body) as GitHubWebhookPayload;
  } catch {
    return null;
  }
}

function commentMentionsBot(body: string | undefined): boolean {
  return Boolean(body && new RegExp(`@${botName}(?=$|[^A-Za-z0-9_-])`, "iu").test(body));
}

function isBotSender(sender: GitHubSender | undefined): boolean {
  return sender?.type === "Bot" || sender?.login === botName || sender?.login === `${botName}[bot]`;
}

function getRepositoryParts(payload: GitHubWebhookPayload): { owner: string; repo: string; fullName: string } | null {
  const fullName = payload.repository?.full_name;
  const owner = payload.repository?.owner?.login ?? fullName?.split("/")[0];
  const repo = payload.repository?.name ?? fullName?.split("/")[1];

  if (!owner || !repo || !fullName) return null;
  return { owner, repo, fullName };
}

function buildState(payload: GitHubWebhookPayload): GitHubReviewState | null {
  const repository = getRepositoryParts(payload);
  if (!repository) return null;

  const issueNumber = payload.issue?.number ?? payload.pull_request?.number;
  const pullRequestNumber = payload.pull_request?.number ?? (payload.issue?.pull_request ? payload.issue.number : null);

  if (!issueNumber || !pullRequestNumber) return null;

  return {
    owner: repository.owner,
    repo: repository.repo,
    repositoryFullName: repository.fullName,
    issueNumber,
    pullRequestNumber,
    commentId: payload.comment?.id,
    headSha: payload.pull_request?.head?.sha ?? null,
    sourceUrl: payload.pull_request?.html_url ?? `https://github.com/${repository.fullName}/pull/${pullRequestNumber}`,
  };
}

function buildAuth(payload: GitHubWebhookPayload, state: GitHubReviewState) {
  const sender = payload.sender ?? payload.comment?.user ?? payload.pull_request?.user;
  const principalId = sender?.id ? `github:${sender.id}` : `github:${sender?.login ?? "unknown"}`;

  return {
    authenticator: "github-connect",
    issuer: `github:${state.owner}`,
    principalId,
    principalType: isBotSender(sender) ? "service" : "user",
    subject: sender?.login ?? "unknown",
    attributes: {
      action: payload.action ?? "",
      issue_number: String(state.issueNumber),
      pull_request_number: String(state.pullRequestNumber ?? ""),
      repository: state.repositoryFullName,
      user_login: sender?.login ?? "",
    },
  };
}

async function getGitHubToken(): Promise<string> {
  return getToken(connectUid, { subject: { type: "app" } });
}

async function getSlackBotToken(): Promise<string> {
  if (slackConnectUid) {
    const credentials = connectSlackCredentials(slackConnectUid);
    const token = credentials.botToken;
    if (typeof token === "function") return await token();
    if (token) return token;
  }

  if (process.env.SLACK_BOT_TOKEN) return process.env.SLACK_BOT_TOKEN;

  throw new Error("Set SLACK_CONNECT_UID for Vercel Connect or SLACK_BOT_TOKEN for Slack posting.");
}

async function githubRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getGitHubToken();
  const response = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${token}`,
      "content-type": "application/json; charset=utf-8",
      "x-github-api-version": "2022-11-28",
      ...init.headers,
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`GitHub API ${response.status} ${response.statusText}: ${errorText}`);
  }

  return (await response.json()) as T;
}

async function fetchPullRequestDiffContext(state: GitHubReviewState): Promise<string> {
  if (!state.pullRequestNumber) return "";

  const files = await githubRequest<PullRequestFile[]>(
    `/repos/${state.owner}/${state.repo}/pulls/${state.pullRequestNumber}/files?per_page=100`,
  );

  const renderedFiles = files.map((file) => {
    const patch = file.patch ?? "[patch omitted by GitHub API]";

    return [`diff --git a/${file.filename} b/${file.filename}`, `# status: ${file.status ?? "modified"}`, patch].join(
      "\n",
    );
  });

  const diff = renderedFiles.join("\n\n").slice(0, 60_000);
  return diff || "[No changed-file patches were returned by the GitHub API.]";
}

function buildReviewMessage(payload: GitHubWebhookPayload, state: GitHubReviewState, diff: string): string {
  const trigger =
    payload.comment?.body ?
      `GitHub PR comment mention: ${payload.comment.body}`
    : `GitHub pull_request.${payload.action ?? "unknown"} event.`;

  return [
    "<github_context>",
    `Repository: ${state.repositoryFullName}`,
    `Pull request: #${state.pullRequestNumber}`,
    state.sourceUrl ? `URL: ${state.sourceUrl}` : undefined,
    payload.pull_request?.title ? `Title: ${payload.pull_request.title}` : undefined,
    payload.pull_request?.head?.ref ? `Head branch: ${payload.pull_request.head.ref}` : undefined,
    state.headSha ? `Head SHA: ${state.headSha}` : undefined,
    `Trigger: ${trigger}`,
    "</github_context>",
    "",
    "Review this PR using the product, code, and QA reviewer council.",
    "Run the product_reviewer, code_reviewer, and qa_reviewer subagents, then synthesize one final PR review.",
    "For this GitHub-triggered run, do not call send_slack_review. Include a Slack Draft section in the final review.",
    "Post the final review as your answer; the GitHub channel will publish it as a PR comment and send the Slack Draft to Slack.",
    "",
    "```diff",
    diff,
    "```",
  ]
    .filter((line): line is string => Boolean(line))
    .join("\n");
}

async function postIssueComment(state: GitHubReviewState, body: string): Promise<void> {
  if (!state.issueNumber) return;

  const chunks = body.match(/[\s\S]{1,62000}/g) ?? [body];

  for (const chunk of chunks) {
    await githubRequest(`/repos/${state.owner}/${state.repo}/issues/${state.issueNumber}/comments`, {
      method: "POST",
      body: JSON.stringify({ body: chunk }),
    });
  }
}

function extractSlackDraft(finalReview: string, state: GitHubReviewState): string {
  const slackSection = finalReview.match(/(?:^|\n)#{1,6}\s*Slack Draft\s*\n+([\s\S]*)$/i);
  const draft = slackSection?.[1]?.trim();

  if (!draft) {
    return [
      `PR #${state.pullRequestNumber ?? state.issueNumber} review completed for ${state.repositoryFullName}.`,
      "",
      finalReview.slice(0, 1800),
    ].join("\n");
  }

  return draft
    .split("\n")
    .map((line) => line.replace(/^>\s?/, ""))
    .join("\n")
    .trim();
}

async function postSlackReview(state: GitHubReviewState, finalReview: string): Promise<{ channelId: string; ts?: string }> {
  const channelId = slackTargetChannelId;
  if (!channelId) throw new Error("Set SLACK_TARGET_CHANNEL_ID before sending Slack notifications.");

  const botToken = await getSlackBotToken();
  const slackDraft = extractSlackDraft(finalReview, state);
  const sourceLine = state.sourceUrl ? `\n\nSource: ${state.sourceUrl}` : "";
  const text = `${slackDraft}${sourceLine}`;

  const response = await fetch("https://slack.com/api/chat.postMessage", {
    method: "POST",
    headers: {
      authorization: `Bearer ${botToken}`,
      "content-type": "application/json; charset=utf-8",
    },
    body: JSON.stringify({
      channel: channelId,
      text,
      unfurl_links: false,
      unfurl_media: false,
    }),
  });

  const body = (await response.json()) as {
    ok?: boolean;
    channel?: string;
    ts?: string;
    error?: string;
  };

  if (!response.ok || !body.ok) {
    throw new Error(body.error ?? `${response.status} ${response.statusText}`);
  }

  return { channelId: body.channel ?? channelId, ts: body.ts };
}

async function addEyesReaction(state: GitHubReviewState): Promise<void> {
  if (!state.commentId) return;

  try {
    await githubRequest(`/repos/${state.owner}/${state.repo}/issues/comments/${state.commentId}/reactions`, {
      method: "POST",
      headers: {
        accept: "application/vnd.github+json",
      },
      body: JSON.stringify({ content: "eyes" }),
    });
  } catch (error) {
    console.warn("github.reaction.failed", {
      error: error instanceof Error ? error.message : String(error),
      repository: state.repositoryFullName,
      commentId: state.commentId,
    });
  }
}

function isDispatchable(payload: GitHubWebhookPayload): boolean {
  if (isBotSender(payload.sender)) return false;

  if (payload.comment && payload.issue?.pull_request) {
    return payload.action === "created" && commentMentionsBot(payload.comment.body);
  }

  if (payload.pull_request) {
    return reviewablePullRequestActions.has(payload.action ?? "") && !payload.pull_request.draft;
  }

  return false;
}

export default defineChannel<GitHubReviewState, { state: GitHubReviewState }>({
  state: initialState,
  kindHint: "github",
  context(state) {
    return { state };
  },
  metadata(state) {
    return {
      repository: state.repositoryFullName,
      issueNumber: state.issueNumber,
      pullRequestNumber: state.pullRequestNumber,
      sourceUrl: state.sourceUrl,
    };
  },
  routes: [
    POST<GitHubReviewState>("/eve/v1/github", async (req, { send, waitUntil }) => {
      const body = await req.text();
      const payload = parsePayload(body, req.headers.get("content-type"));
      const state = payload ? buildState(payload) : null;
      const shouldDispatch = Boolean(payload && state && isDispatchable(payload));

      console.info("github.connect.webhook.received", {
        action: payload?.action,
        botName,
        eventHeader: req.headers.get("x-github-event"),
        hasCommentBody: Boolean(payload?.comment?.body),
        repository: payload?.repository?.full_name,
        shouldDispatch,
      });

      if (!payload || !state || !shouldDispatch) {
        return Response.json({ ok: true, ignored: true });
      }

      waitUntil(
        (async () => {
          const diff = await fetchPullRequestDiffContext(state);
          const message = buildReviewMessage(payload, state, diff);

          await send(message, {
            auth: buildAuth(payload, state),
            continuationToken: `pr:${state.repositoryFullName}:${state.pullRequestNumber}:${payload.comment?.id ?? state.headSha ?? payload.action ?? "event"}`,
            state,
            title: `Review ${state.repositoryFullName}#${state.pullRequestNumber}`,
          });
        })().catch(async (error) => {
          console.error("github.connect.dispatch.failed", {
            error: error instanceof Error ? error.message : String(error),
            repository: state.repositoryFullName,
            pullRequestNumber: state.pullRequestNumber,
          });

          await postIssueComment(
            state,
            [
              "I received the GitHub trigger, but could not start the PR review.",
              "",
              `Error: ${error instanceof Error ? error.message : String(error)}`,
            ].join("\n"),
          );
        }),
      );

      return Response.json({ ok: true, queued: true });
    }),
  ],
  events: {
    async "turn.started"(_event, channel) {
      await addEyesReaction(channel.state);
    },
    async "message.completed"(event, channel) {
      if (event.finishReason === "tool-calls" || !event.message) return;
      await postIssueComment(channel.state, event.message);

      if (channel.state.slackDelivered) return;

      try {
        const slack = await postSlackReview(channel.state, event.message);
        channel.state.slackDelivered = true;
        channel.state.slackDeliveryStatus = "sent";
        channel.state.slackTs = slack.ts;

        console.info("github.slack.sent", {
          channelId: slack.channelId,
          pullRequestNumber: channel.state.pullRequestNumber,
          repository: channel.state.repositoryFullName,
          ts: slack.ts,
        });
      } catch (error) {
        channel.state.slackDeliveryStatus = "failed";

        const message = error instanceof Error ? error.message : String(error);
        console.error("github.slack.failed", {
          error: message,
          pullRequestNumber: channel.state.pullRequestNumber,
          repository: channel.state.repositoryFullName,
        });

        await postIssueComment(
          channel.state,
          ["The PR review posted, but Slack notification failed.", "", `Error: ${message}`].join("\n"),
        );
      }
    },
    async "input.requested"(_event, channel) {
      await postIssueComment(
        channel.state,
        "This GitHub-triggered review requested human input. Please run the review from the web workbench if you want approval-gated Slack delivery.",
      );
    },
    async "turn.failed"(event, channel) {
      await postIssueComment(
        channel.state,
        [`I could not complete this PR review.`, "", `Error: ${event.message}`].join("\n"),
      );
    },
    async "session.failed"(event, channel) {
      await postIssueComment(
        channel.state,
        [`This PR review session failed.`, "", `Error: ${event.message}`].join("\n"),
      );
    },
  },
});
