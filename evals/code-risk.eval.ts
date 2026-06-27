import { defineEval } from "eve/evals";

const diff = `diff --git a/app/api/profile/route.ts b/app/api/profile/route.ts
--- a/app/api/profile/route.ts
+++ b/app/api/profile/route.ts
@@ -1,6 +1,6 @@
 export async function POST(request: Request) {
   const body = await request.json();
-  await updateProfile(session.user.id, body);
+  await updateProfile(body.userId, body);
   return Response.json({ ok: true });
 }`;

export default defineEval({
  description: "Code reviewer should identify trusting user-controlled identity.",
  async test(t) {
    await t.send(`Review this pasted diff:\n\n\`\`\`diff\n${diff}\n\`\`\``);
    t.succeeded();
    t.calledTool("prepare_review_input");
    t.calledTool("code_reviewer");
    t.messageIncludes(/userId|auth|authorization|identity|security/i);
  },
});
