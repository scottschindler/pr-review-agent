import { defineEval } from "eve/evals";

const diff = `diff --git a/lib/calculate-discount.ts b/lib/calculate-discount.ts
--- a/lib/calculate-discount.ts
+++ b/lib/calculate-discount.ts
@@ -1,5 +1,5 @@
 export function calculateDiscount(total: number, coupon?: Coupon) {
-  if (!coupon) return 0;
+  if (!coupon || coupon.expiresAt < new Date()) return 0;
   return total * coupon.percentOff;
 }`;

export default defineEval({
  description: "QA reviewer should request edge-case coverage for date handling.",
  async test(t) {
    await t.send(`Review this pasted diff:\n\n\`\`\`diff\n${diff}\n\`\`\``);
    t.succeeded();
    t.calledTool("prepare_review_input");
    t.calledTool("qa_reviewer");
    t.messageIncludes(/edge|timezone|expired|date|test/i);
  },
});
