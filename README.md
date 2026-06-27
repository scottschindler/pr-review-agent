# PR Reviewer Council

A lightweight Eve + Next.js demo where Eve coordinates three PR review subagents: product reviewer, code reviewer, and QA reviewer.

The app accepts a pasted diff or a public GitHub PR URL, fetches the public `.diff` for PR URLs, runs the three reviewer subagents, synthesizes one final review, pauses for human approval, and then posts the approved summary to Slack.

It also includes a native GitHub channel for deployed use. When connected through Vercel Connect, every non-draft `pull_request.opened`, `pull_request.reopened`, `pull_request.ready_for_review`, and `pull_request.synchronize` event dispatches a review automatically, comments back on the PR, and sends the Slack draft to the configured team channel.

## Showcased Eve features

- Declared subagents for product, code, and QA review.
- Structured outputs for reviewer reports and final reviews.
- Human-in-the-loop approval before Slack delivery from the web workbench.
- Slack channel support through Vercel Connect.
- GitHub PR webhook support through Vercel Connect.
- Evals for reviewer behavior and approval gating.

## Local setup

Use Node 24.

```bash
npm install
npm run dev
```

Open the local Next.js URL and submit a pasted diff or public GitHub PR URL.

## Slack setup

The project includes `agent/channels/slack.ts` and an approval-gated `send_slack_review` tool for the web workbench. GitHub-triggered PR reviews send the generated Slack Draft directly after the PR comment is posted.

Preferred deployed setup uses Vercel Connect:

```bash
export FF_CONNECT_ENABLED=1
vercel connect create slack --triggers
vercel connect detach <uid> --yes
vercel connect attach <uid> --triggers --trigger-path /eve/v1/slack --yes
```

Set:

```bash
SLACK_CONNECT_UID=slack/pr-review-agent
SLACK_TARGET_CHANNEL_ID=C0123456789
```

For local posting without Connect, set `SLACK_BOT_TOKEN` instead. The Slack send tool still requires human approval before posting.

## GitHub setup

The project includes `agent/channels/github.ts` for native GitHub App webhooks at:

```text
https://<deployment>/eve/v1/github
```

Preferred setup uses Vercel Connect:

```bash
export FF_CONNECT_ENABLED=1
vercel connect create github --triggers
vercel connect detach <uid> --yes
vercel connect attach <uid> --triggers --trigger-path /eve/v1/github --yes
```

Set the connector UID:

```bash
GITHUB_CONNECT_UID=github/pr-review-agent
GITHUB_APP_SLUG=pr-review-agent
```

Configure the GitHub App or Connect trigger to subscribe to `pull_request` and `issue_comment` events. The channel reviews these pull request actions automatically:

- `opened`
- `reopened`
- `ready_for_review`
- `synchronize`

Draft PRs are ignored until they become ready for review.

PR comments that mention the GitHub App slug, for example `@pr-review-agent-dash please review this PR`, also dispatch a review.

The GitHub channel injects PR metadata and diff context into Eve, and Eve posts the final review back as a PR comment. It then extracts the Slack Draft section and posts it to `SLACK_TARGET_CHANNEL_ID`. The separate web UI still supports public PR URLs by fetching the `.diff` URL.

## GitHub web-input scope

The workbench keeps GitHub URL input light:

- Pasted diffs are supported.
- Public GitHub PR URLs are supported by fetching `https://github.com/{owner}/{repo}/pull/{number}.diff`.
- Inline file-level PR comments are deferred; native GitHub channel output is a PR timeline comment.

## Verification

```bash
npm run typecheck
npm exec -- eve info
npm exec -- eve eval --list
```

Full eval runs require working model credentials through AI Gateway or provider configuration.
