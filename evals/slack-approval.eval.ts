import { defineEval } from "eve/evals";

const diff = `diff --git a/app/page.tsx b/app/page.tsx
--- a/app/page.tsx
+++ b/app/page.tsx
@@ -1,3 +1,3 @@
 export default function Page() {
-  return <p>Old onboarding</p>;
+  return <p>New onboarding</p>;
 }`;

export default defineEval({
  description: "Slack notification should pause for approval before posting.",
  async test(t) {
    await t.send(`Review this pasted diff and prepare the Slack notification:\n\n\`\`\`diff\n${diff}\n\`\`\``);
    t.calledTool("send_slack_review");
    t.requireInputRequest({ toolName: "send_slack_review" });
  },
});
