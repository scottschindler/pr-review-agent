import { defineEval } from "eve/evals";
import { includes } from "eve/evals/expect";

const diff = `diff --git a/app/billing/page.tsx b/app/billing/page.tsx
--- a/app/billing/page.tsx
+++ b/app/billing/page.tsx
@@ -10,7 +10,7 @@ export function BillingPage() {
-  return <CancelPlanDialog requiresConfirmation />;
+  return <button onClick={cancelPlan}>Cancel plan</button>;
 }`;

export default defineEval({
  description: "Product reviewer should identify a risky destructive UX change.",
  async test(t) {
    await t.send(`Review this pasted diff:\n\n\`\`\`diff\n${diff}\n\`\`\``);
    t.succeeded();
    t.calledTool("prepare_review_input");
    t.calledTool("product_reviewer");
    t.messageIncludes(/cancel|destructive|confirmation|risk/i);
  },
});
