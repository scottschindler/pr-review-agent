import { connectSlackCredentials } from "@vercel/connect/eve";
import { defineTool } from "eve/tools";
import { always } from "eve/tools/approval";
import { z } from "zod";

const slackMessageInputSchema = z.object({
  message: z.string().min(1),
  channelId: z.string().optional(),
  sourceUrl: z.string().optional(),
  verdict: z.enum(["approve", "approve_with_notes", "request_changes"]),
});

async function resolveBotToken(): Promise<string> {
  const connectUid = process.env.SLACK_CONNECT_UID;
  if (connectUid) {
    const credentials = connectSlackCredentials(connectUid);
    const token = credentials.botToken;
    if (typeof token === "function") return await token();
    if (token) return token;
  }

  if (process.env.SLACK_BOT_TOKEN) {
    return process.env.SLACK_BOT_TOKEN;
  }

  throw new Error("Set SLACK_CONNECT_UID for Vercel Connect or SLACK_BOT_TOKEN for local Slack posting.");
}

export default defineTool({
  description:
    "Send the approved final PR review notification to Slack. This external side effect always requires human approval.",
  inputSchema: slackMessageInputSchema,
  outputSchema: z.object({
    ok: z.boolean(),
    channelId: z.string(),
    ts: z.string().optional(),
    error: z.string().optional(),
  }),
  approval: always(),
  async execute(input) {
    const channelId = input.channelId ?? process.env.SLACK_TARGET_CHANNEL_ID;
    if (!channelId) {
      throw new Error("Set SLACK_TARGET_CHANNEL_ID or pass channelId before sending Slack notifications.");
    }

    const botToken = await resolveBotToken();
    const text = input.sourceUrl ? `${input.message}\n\nSource: ${input.sourceUrl}` : input.message;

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
      return {
        ok: false,
        channelId,
        error: body.error ?? `${response.status} ${response.statusText}`,
      };
    }

    return {
      ok: true,
      channelId: body.channel ?? channelId,
      ts: body.ts,
    };
  },
  toModelOutput(output) {
    if (output.ok) {
      return { type: "text", value: `Slack notification sent to ${output.channelId}.` };
    }

    return {
      type: "text",
      value: `Slack notification failed for ${output.channelId}: ${output.error ?? "unknown error"}.`,
    };
  },
});
