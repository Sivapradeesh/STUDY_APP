"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Layers, ListChecks } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { features } from "@/config/features";
import { useUserId } from "@/features/auth/auth-provider";
import { questionsJson } from "@/features/practice/hooks";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { AppError, errorMessage } from "@/lib/supabase/errors";
import { pluralize } from "@/lib/utilities/format";
import { createDeckWithCards, createTest, findDeckFromMessage, findTestFromMessage, LIMITS, type TestQuestion } from "@/services/revision";

/**
 * Saves AI flashcards as a deck. The deck remembers the answer it came from,
 * so the button turns into "Open deck" and the same answer isn't saved twice.
 */
export function SaveDeckButton({ messageId, title, cards, subjectId }: { messageId: string; title: string; cards: { front: string; back: string }[]; subjectId: string | null }) {
  const userId = useUserId();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const existing = useQuery({ queryKey: [...qk.decks, "from-message", messageId], queryFn: () => findDeckFromMessage(getSupabase(), messageId), enabled: features.flashcards });
  if (!features.flashcards) return null;

  if (existing.data) {
    return (
      <Button asChild variant="outline" size="sm">
        <Link href={`/flashcards?deck=${existing.data.id}`}>
          <Layers /> Saved · Open deck
        </Link>
      </Button>
    );
  }

  async function save() {
    setPending(true);
    try {
      const deck = await createDeckWithCards(
        getSupabase(),
        { user_id: userId, name: (title.trim() || "AI flashcards").slice(0, LIMITS.deckName), subject_id: subjectId, source_message_id: messageId },
        cards,
        "ai",
      );
      toast.success(`Saved ${pluralize(cards.length, "card")} as “${deck.name}”`, { action: { label: "Study", onClick: () => router.push(`/flashcards/study?deck=${deck.id}`) } });
    } catch (error) {
      if (!(error instanceof AppError && error.code === "23505")) toast.error(errorMessage(error));
    } finally {
      setPending(false);
      void queryClient.invalidateQueries({ queryKey: qk.decks });
    }
  }

  return (
    <Button variant="outline" size="sm" onClick={() => void save()} disabled={pending || existing.isPending}>
      {pending ? <Spinner /> : <Layers />} Save as flashcard deck
    </Button>
  );
}

/** Saves an AI quiz or practice test so it can be taken again and scored. */
export function SaveTestButton({
  messageId,
  title,
  description,
  questions,
  subjectId,
}: {
  messageId: string;
  title: string;
  description?: string;
  questions: TestQuestion[];
  subjectId: string | null;
}) {
  const userId = useUserId();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const existing = useQuery({ queryKey: [...qk.practiceTests, "from-message", messageId], queryFn: () => findTestFromMessage(getSupabase(), messageId), enabled: features.practice });
  if (!features.practice || !questions.length) return null;

  if (existing.data) {
    return (
      <Button asChild variant="outline" size="sm">
        <Link href={`/practice?test=${existing.data.id}`}>
          <ListChecks /> Saved · Open test
        </Link>
      </Button>
    );
  }

  async function save() {
    setPending(true);
    try {
      const test = await createTest(getSupabase(), {
        user_id: userId,
        title: (title.trim() || "AI practice test").slice(0, LIMITS.testTitle),
        description: description?.trim().slice(0, 2000) || null,
        subject_id: subjectId,
        source: "ai",
        source_message_id: messageId,
        questions: questionsJson(questions.slice(0, LIMITS.questions)),
      });
      toast.success(`Saved “${test.title}” to practice tests`);
    } catch (error) {
      if (!(error instanceof AppError && error.code === "23505")) toast.error(errorMessage(error));
    } finally {
      setPending(false);
      void queryClient.invalidateQueries({ queryKey: qk.practiceTests });
    }
  }

  return (
    <Button variant="outline" size="sm" onClick={() => void save()} disabled={pending || existing.isPending}>
      {pending ? <Spinner /> : <ListChecks />} Save as practice test
    </Button>
  );
}
