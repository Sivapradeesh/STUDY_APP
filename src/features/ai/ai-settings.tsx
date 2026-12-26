"use client";

import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { SettingsCard } from "@/features/settings/settings-card";

import { useAiConsent, useConversations, useDeleteAllConversations } from "./hooks";

/** Settings → Data: AI consent and conversation history. */
export function AiSettings() {
  const consent = useAiConsent();
  const conversations = useConversations();
  const removeAll = useDeleteAllConversations();
  const [confirm, setConfirm] = useState(false);
  const count = conversations.data?.length ?? 0;

  return (
    <SettingsCard
      title="AI assistant"
      description="The AI only sees your questions and the material you pick, never your name, email or other profile details."
    >
      <div className="flex flex-wrap gap-2">
        {consent.consented ? (
          <Button
            variant="outline"
            disabled={consent.pending}
            onClick={async () => {
              await consent.withdraw();
              toast.success("AI access turned off. You'll be asked again before it's used.");
            }}
          >
            Withdraw AI consent
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">You haven&apos;t agreed to use the AI assistant, so nothing is sent.</p>
        )}
        <Button variant="outline" disabled={!count} onClick={() => setConfirm(true)}>
          Delete AI history{count ? ` (${count})` : ""}
        </Button>
      </div>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Delete all AI conversations?"
        description="Every conversation and answer is deleted for good. Notes and planner tasks you saved from them stay."
        confirmLabel="Delete all"
        destructive
        onConfirm={async () => {
          await removeAll.mutateAsync();
          toast.success("AI history deleted");
        }}
      />
    </SettingsCard>
  );
}
