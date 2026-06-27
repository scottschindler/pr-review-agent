"use client";

import { useState } from "react";
import { useEveAgent } from "eve/react";
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  ClipboardIcon,
  GitPullRequestIcon,
  MessageSquareIcon,
  SendIcon,
  UsersIcon,
} from "lucide-react";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { AgentMessage } from "./agent-message";
import { buildReviewPrompt } from "@/agent/lib/github";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type SourceType = "github_pr_url" | "pasted_diff";

const examples = {
  github_pr_url: "https://github.com/vercel/eve/pull/123",
  pasted_diff: `diff --git a/app/page.tsx b/app/page.tsx
index 1111111..2222222 100644
--- a/app/page.tsx
+++ b/app/page.tsx
@@ -1,6 +1,6 @@
 export default function Page() {
-  return <button>Delete</button>;
+  return <button onClick={() => fetch("/api/delete-account")}>Delete</button>;
 }`,
};

export function AgentChat() {
  const agent = useEveAgent();
  const [sourceType, setSourceType] = useState<SourceType>("github_pr_url");
  const [source, setSource] = useState("");
  const [reviewGoal, setReviewGoal] = useState("");

  const isBusy = agent.status === "submitted" || agent.status === "streaming";
  const canSubmit = source.trim().length > 0 && !isBusy;
  const hasMessages = agent.data.messages.length > 0;

  const handleSubmit = async () => {
    if (!canSubmit) return;

    await agent.send({
      message: buildReviewPrompt({
        sourceType,
        source,
        reviewGoal: reviewGoal.trim() || undefined,
      }),
    });
  };

  return (
    <main className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="border-b bg-card">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-muted-foreground text-sm">
              <UsersIcon className="size-4" />
              <span>Eve subagent demo</span>
            </div>
            <h1 className="mt-1 font-semibold text-3xl tracking-normal">PR Reviewer Council</h1>
            <p className="mt-2 max-w-2xl text-muted-foreground text-sm">
              Paste a diff or public PR URL. Eve runs product, code, and QA reviewers,
              synthesizes one review, then asks before sending Slack.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4 lg:w-auto">
            <Feature icon={GitPullRequestIcon} label="PR URL" />
            <Feature icon={UsersIcon} label="3 reviewers" />
            <Feature icon={CheckCircle2Icon} label="Approval" />
            <Feature icon={MessageSquareIcon} label="Slack" />
          </div>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-7xl flex-1 gap-4 px-4 py-4 sm:px-6 lg:grid-cols-[420px_minmax(0,1fr)]">
        <section className="flex min-h-0 flex-col gap-4">
          <div className="rounded-lg border bg-card p-4 shadow-xs">
            <div className="flex rounded-md border bg-muted p-1">
              <ModeButton
                active={sourceType === "github_pr_url"}
                icon={GitPullRequestIcon}
                label="PR URL"
                onClick={() => setSourceType("github_pr_url")}
              />
              <ModeButton
                active={sourceType === "pasted_diff"}
                icon={ClipboardIcon}
                label="Diff"
                onClick={() => setSourceType("pasted_diff")}
              />
            </div>

            <div className="mt-4 space-y-3">
              <label className="block font-medium text-sm" htmlFor="source">
                {sourceType === "github_pr_url" ? "Public GitHub PR URL" : "Pasted diff"}
              </label>
              {sourceType === "github_pr_url" ? (
                <Input
                  id="source"
                  onChange={(event) => setSource(event.target.value)}
                  placeholder={examples.github_pr_url}
                  value={source}
                />
              ) : (
                <Textarea
                  className="min-h-64 resize-y font-mono text-xs"
                  id="source"
                  onChange={(event) => setSource(event.target.value)}
                  placeholder={examples.pasted_diff}
                  value={source}
                />
              )}

              <label className="block font-medium text-sm" htmlFor="goal">
                Review goal
              </label>
              <Input
                id="goal"
                onChange={(event) => setReviewGoal(event.target.value)}
                placeholder="Optional: focus on release risk, tests, UX, security..."
                value={reviewGoal}
              />

              <Button className="w-full" disabled={!canSubmit} onClick={handleSubmit} type="button">
                <SendIcon className="size-4" />
                Run council review
              </Button>
            </div>
          </div>

          <div className="rounded-lg border bg-card p-4 shadow-xs">
            <h2 className="font-medium text-sm">Review flow</h2>
            <ol className="mt-3 space-y-3 text-sm">
              <FlowStep label="Normalize source" text="Fetch public .diff or use the pasted diff." />
              <FlowStep label="Delegate" text="Run product, code, and QA subagents." />
              <FlowStep label="Synthesize" text="Combine structured findings into one review." />
              <FlowStep label="Approve Slack" text="Pause before the team notification posts." />
            </ol>
          </div>
        </section>

        <section className="flex min-h-[560px] flex-col rounded-lg border bg-card shadow-xs">
          <div className="flex h-14 shrink-0 items-center justify-between border-b px-4">
            <div>
              <h2 className="font-medium text-sm">Council output</h2>
              <p className="text-muted-foreground text-xs">
                Tool cards show subagents, structured outputs, and Slack approval.
              </p>
            </div>
            <StatusPill status={agent.status} />
          </div>

          {agent.error ? (
            <div className="m-4 flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm">
              <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-destructive" />
              <div>
                <p className="font-medium">Request failed</p>
                <p className="mt-0.5 text-muted-foreground">{agent.error.message}</p>
              </div>
            </div>
          ) : null}

          {hasMessages ? (
            <Conversation className="min-h-0 flex-1">
              <ConversationContent className="gap-6 px-4 py-6">
                {agent.data.messages.map((message, index) => (
                  <AgentMessage
                    canRespond={!isBusy}
                    isStreaming={
                      agent.status === "streaming" && index === agent.data.messages.length - 1
                    }
                    key={message.id}
                    message={message}
                    onInputResponses={(inputResponses) => agent.send({ inputResponses })}
                  />
                ))}
              </ConversationContent>
              <ConversationScrollButton />
            </Conversation>
          ) : (
            <div className="flex flex-1 items-center justify-center px-6 text-center">
              <div className="max-w-sm">
                <UsersIcon className="mx-auto size-8 text-muted-foreground" />
                <h3 className="mt-3 font-medium">No review yet</h3>
                <p className="mt-2 text-muted-foreground text-sm">
                  Submit a PR URL or diff to watch Eve coordinate the reviewer council.
                </p>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function Feature({
  icon: Icon,
  label,
}: {
  readonly icon: typeof GitPullRequestIcon;
  readonly label: string;
}) {
  return (
    <div className="flex items-center gap-2 rounded-md border bg-background px-3 py-2">
      <Icon className="size-4 text-muted-foreground" />
      <span className="whitespace-nowrap">{label}</span>
    </div>
  );
}

function ModeButton({
  active,
  icon: Icon,
  label,
  onClick,
}: {
  readonly active: boolean;
  readonly icon: typeof GitPullRequestIcon;
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <button
      className={cn(
        "flex h-9 flex-1 items-center justify-center gap-2 rounded-sm px-3 text-sm transition-colors",
        active ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
      )}
      onClick={onClick}
      type="button"
    >
      <Icon className="size-4" />
      {label}
    </button>
  );
}

function FlowStep({ label, text }: { readonly label: string; readonly text: string }) {
  return (
    <li className="flex gap-3">
      <span className="mt-1 size-2 shrink-0 rounded-full bg-foreground" />
      <span>
        <span className="block font-medium">{label}</span>
        <span className="text-muted-foreground">{text}</span>
      </span>
    </li>
  );
}

function StatusPill({ status }: { readonly status: ReturnType<typeof useEveAgent>["status"] }) {
  const active = status === "submitted" || status === "streaming";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-md border px-2.5 py-1 text-xs",
        active
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          : "bg-background text-muted-foreground",
      )}
    >
      <span className={cn("size-1.5 rounded-full", active ? "bg-emerald-500" : "bg-muted-foreground")} />
      {status}
    </span>
  );
}
