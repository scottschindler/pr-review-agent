import { connectSlackCredentials } from "@vercel/connect/eve";
import { slackChannel } from "eve/channels/slack";

const connectUid = process.env.SLACK_CONNECT_UID;

export default slackChannel({
  credentials: connectUid ? connectSlackCredentials(connectUid) : undefined,
  threadContext: { since: "last-agent-reply" },
});
