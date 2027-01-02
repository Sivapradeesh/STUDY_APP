"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleStop, FileAudio, Mic, Pause, Play, Square, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PageHeader } from "@/components/common/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useUserId } from "@/features/auth/auth-provider";
import { DestinationSelect, type Destination } from "@/features/documents/destination-select";
import { useDocuments } from "@/features/documents/hooks";
import { prepareFile, storeDocument } from "@/features/documents/upload";
import { useSubjects } from "@/features/subjects/hooks";
import { appendDictation, useDictation, useSpeechSupported } from "@/hooks/use-dictation";
import { useTimeZone } from "@/hooks/use-profile";
import { AUDIO_ACCEPT, baseName } from "@/lib/files/file-types";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import { formatBytes, formatClock } from "@/lib/utilities/format";
import { cn } from "@/lib/utils";
import { signedUrl, type DocumentSummary } from "@/services/documents";
import { useRecorder, useRecordingSupported } from "./use-recorder";

function defaultName(zone: string) {
  const when = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: zone }).format(new Date());
  return `Lecture ${when}`;
}

export function RecordingsRoute() {
  return (
    <div>
      <PageHeader title="Recordings" description="Record lectures and keep them with your subjects. Recordings are private and saved in Documents." />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Recorder />
        <RecordingList />
      </div>
    </div>
  );
}

function useRefreshDocuments() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: qk.documents });
    void queryClient.invalidateQueries({ queryKey: qk.storageUsage });
    void queryClient.invalidateQueries({ queryKey: qk.subjects });
  };
}

function Recorder() {
  const supported = useRecordingSupported();
  const speech = useSpeechSupported();
  const zone = useTimeZone();
  const userId = useUserId();
  const router = useRouter();
  const refresh = useRefreshDocuments();
  const rec = useRecorder();
  const [liveTranscript, setLiveTranscript] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [name, setName] = useState("");
  const [destination, setDestination] = useState<Destination>({ subjectId: null, folderId: null });
  const [saving, setSaving] = useState<number | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const dictation = useDictation((text) => setTranscript((t) => appendDictation(t, text)), { keepAlive: true });
  const fileInput = useRef<HTMLInputElement>(null);

  const active = rec.status === "recording" || rec.status === "paused" || rec.status === "starting";
  const unsaved = active || rec.status === "stopped";

  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  // The live transcript follows the recording: it pauses, resumes and stops with it.
  const { start: startDictation, stop: stopDictation, listening } = dictation;
  useEffect(() => {
    if (!liveTranscript) return;
    if (rec.status === "recording" && !listening) startDictation();
    if (rec.status !== "recording" && listening) stopDictation();
  }, [rec.status, liveTranscript, listening, startDictation, stopDictation]);

  useEffect(() => {
    if (dictation.error && liveTranscript) toast.error(`Live transcript stopped: ${dictation.error} The recording continues.`);
  }, [dictation.error, liveTranscript]);

  const preview = useMemo(() => (rec.result ? URL.createObjectURL(rec.result.blob) : null), [rec.result]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  function begin() {
    setTranscript("");
    setName(defaultName(zone));
    void rec.start();
  }

  async function save() {
    if (!rec.result) return;
    const title = (name.trim() || defaultName(zone)).replace(/\.[a-z0-9]{1,5}$/i, "");
    setSaving(0);
    try {
      const prepared = await prepareFile(rec.result.blob, `${title}.${rec.result.ext}`);
      const doc = await storeDocument(prepared, {
        userId,
        subjectId: destination.subjectId,
        folderId: destination.folderId,
        source: "recording",
        text: transcript.trim() ? { text: transcript.trim(), source: "transcript" } : null,
        onProgress: (f) => setSaving(f),
      });
      refresh();
      rec.reset();
      setTranscript("");
      toast.success("Recording saved", { description: doc.name, action: { label: "Open", onClick: () => router.push(`/documents/view?id=${doc.id}`) } });
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(null);
    }
  }

  async function upload(file: File) {
    setSaving(0);
    try {
      const prepared = await prepareFile(file, file.name);
      if (prepared.type.kind !== "audio") throw new Error("Choose an audio file: MP3, M4A, WAV, WebM or OGG.");
      const doc = await storeDocument(prepared, { userId, subjectId: destination.subjectId, folderId: destination.folderId, source: "upload", onProgress: (f) => setSaving(f) });
      refresh();
      toast.success("Audio uploaded", { description: doc.name, action: { label: "Open", onClick: () => router.push(`/documents/view?id=${doc.id}`) } });
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(null);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  if (!supported) {
    return (
      <Alert>
        <Mic />
        <AlertTitle>This browser can&apos;t record audio</AlertTitle>
        <AlertDescription>Open Pulsera in a recent Chrome, Edge, Firefox or Safari to record. You can still upload audio files in Documents.</AlertDescription>
      </Alert>
    );
  }

  return (
    <section className="rounded-2xl border bg-card p-5 shadow-soft sm:p-6" aria-label="Recorder">
      {rec.status === "stopped" && rec.result && preview ? (
        <div className="grid gap-5">
          <div>
            <h2 className="text-lg font-semibold">Review and save</h2>
            <p className="text-sm text-muted-foreground">
              {formatClock(Math.round(rec.result.durationMs / 1000))} · {formatBytes(rec.result.blob.size)}
              {rec.limitReached && " · stopped at the length limit"}
            </p>
          </div>
          <audio controls src={preview} className="w-full" preload="metadata" />
          <div className="grid gap-2">
            <Label htmlFor="recording-name">Name</Label>
            <Input id="recording-name" value={name} maxLength={200} onChange={(e) => setName(e.target.value)} />
          </div>
          <DestinationSelect value={destination} onChange={setDestination} idPrefix="recording" />
          {(transcript || liveTranscript) && (
            <div className="grid gap-2">
              <Label htmlFor="recording-transcript">Live transcript</Label>
              <Textarea id="recording-transcript" rows={6} value={transcript} onChange={(e) => setTranscript(e.target.value)} placeholder="Nothing was transcribed." />
              <p className="text-xs text-muted-foreground">Fix any mistakes before saving. It&apos;s stored with the recording so search can find it.</p>
            </div>
          )}
          {saving !== null && <Progress value={Math.round(saving * 100)} aria-label="Saving recording" />}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirmDiscard(true)} disabled={saving !== null}>
              <Trash2 /> Discard
            </Button>
            <Button onClick={() => void save()} disabled={saving !== null}>
              {saving !== null && <Spinner />} Save recording
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-6">
          <div className="flex flex-col items-center gap-4 py-4 text-center">
            <div className="tabular text-5xl font-semibold tracking-tight" aria-live="off">
              {formatClock(Math.floor(rec.elapsedMs / 1000))}
            </div>
            <LevelMeter level={rec.status === "recording" ? rec.level : 0} />
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {rec.status === "recording"
                ? `Recording · ${formatBytes(rec.bytes)}`
                : rec.status === "paused"
                  ? "Paused"
                  : rec.status === "starting"
                    ? "Waiting for the microphone…"
                    : "Ready to record. Keep this page open while recording."}
            </p>
            <div className="flex items-center gap-3">
              {rec.status === "idle" || rec.status === "starting" ? (
                <Button size="lg" className="h-14 rounded-full px-7 text-base" onClick={begin} disabled={rec.status === "starting" || saving !== null}>
                  {rec.status === "starting" ? <Spinner /> : <span className="size-3 rounded-full bg-red-500" aria-hidden />} Start recording
                </Button>
              ) : (
                <>
                  {rec.status === "recording" ? (
                    <Button size="lg" variant="outline" className="h-14 rounded-full px-6" onClick={rec.pause}>
                      <Pause /> Pause
                    </Button>
                  ) : (
                    <Button size="lg" variant="outline" className="h-14 rounded-full px-6" onClick={rec.resume}>
                      <Play /> Resume
                    </Button>
                  )}
                  <Button size="lg" variant="destructive" className="h-14 rounded-full px-6" onClick={rec.stop}>
                    <Square className="fill-current" /> Stop
                  </Button>
                </>
              )}
            </div>
            {rec.error && (
              <p role="alert" className="max-w-md text-sm text-destructive">
                {rec.error}
              </p>
            )}
          </div>

          {active && liveTranscript && (
            <div className="max-h-48 overflow-y-auto rounded-xl border bg-muted/40 p-3 text-sm" aria-live="polite" aria-label="Live transcript">
              {transcript || dictation.interim ? (
                <>
                  {transcript} <span className="text-muted-foreground">{dictation.interim}</span>
                </>
              ) : (
                <span className="text-muted-foreground">{rec.status === "paused" ? "Paused." : "Listening… words appear here as they're recognised."}</span>
              )}
            </div>
          )}

          <div className="grid gap-4 border-t pt-5">
            {speech && (
              <div className="flex items-start justify-between gap-4">
                <div className="grid gap-1">
                  <Label htmlFor="live-transcript">Live transcript</Label>
                  <p className="text-xs text-muted-foreground">
                    Writes down what&apos;s said while you record, using your browser&apos;s speech service (in Chrome, Google&apos;s). It works best close to the speaker.
                  </p>
                </div>
                <Switch id="live-transcript" checked={liveTranscript} onCheckedChange={setLiveTranscript} disabled={active} />
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">Already have a recording? Upload an MP3, M4A, WAV, WebM or OGG file.</p>
              <input ref={fileInput} type="file" accept={AUDIO_ACCEPT} className="hidden" onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
              <Button variant="outline" size="sm" onClick={() => fileInput.current?.click()} disabled={active || saving !== null}>
                {saving !== null ? <Spinner /> : <Upload />} Upload audio
              </Button>
            </div>
            {saving !== null && rec.status === "idle" && <Progress value={Math.round(saving * 100)} aria-label="Uploading audio" />}
          </div>
        </div>
      )}
      <ConfirmDialog
        open={confirmDiscard}
        onOpenChange={setConfirmDiscard}
        title="Discard this recording?"
        description="It hasn't been saved, so it will be lost."
        confirmLabel="Discard"
        destructive
        onConfirm={() => {
          rec.reset();
          setTranscript("");
        }}
      />
    </section>
  );
}

function LevelMeter({ level }: { level: number }) {
  const bars = 24;
  return (
    <div className="flex h-10 items-center gap-1" aria-hidden>
      {Array.from({ length: bars }, (_, i) => {
        const centre = 1 - Math.abs(i - (bars - 1) / 2) / (bars / 2);
        const height = 8 + Math.round(level * centre * 32);
        return <span key={i} className={cn("w-1.5 rounded-full transition-[height] duration-100", level > 0.02 ? "bg-primary" : "bg-muted")} style={{ height }} />;
      })}
    </div>
  );
}

function RecordingList() {
  const documents = useDocuments();
  const { data: subjects = [] } = useSubjects();
  const subjectName = useMemo(() => new Map(subjects.map((s) => [s.id, s.name])), [subjects]);
  const [playing, setPlaying] = useState<string | null>(null);
  const recordings = (documents.data?.documents ?? []).filter((d) => d.kind === "audio").sort((a, b) => b.created_at.localeCompare(a.created_at));

  return (
    <section className="rounded-2xl border bg-card shadow-soft" aria-labelledby="recordings-heading">
      <h2 id="recordings-heading" className="border-b px-4 py-3 text-sm font-semibold">
        Your recordings
      </h2>
      {documents.isPending ? (
        <div className="space-y-2 p-4">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
      ) : !recordings.length ? (
        <Empty className="py-10">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FileAudio />
            </EmptyMedia>
            <EmptyTitle>No recordings yet</EmptyTitle>
            <EmptyDescription>Recordings and audio files you upload are listed here.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="divide-y">
          {recordings.map((doc) => (
            <li key={doc.id} className="px-4 py-3">
              <div className="flex items-center gap-3">
                <Button
                  variant={playing === doc.id ? "secondary" : "outline"}
                  size="icon"
                  className="shrink-0 rounded-full"
                  onClick={() => setPlaying((p) => (p === doc.id ? null : doc.id))}
                  aria-label={playing === doc.id ? `Close player for ${doc.name}` : `Play ${doc.name}`}
                >
                  {playing === doc.id ? <CircleStop /> : <Play />}
                </Button>
                <div className="min-w-0 flex-1">
                  <Link href={`/documents/view?id=${doc.id}`} className="block truncate text-sm font-medium hover:underline">
                    {baseName(doc.name)}
                  </Link>
                  <p className="truncate text-xs text-muted-foreground">
                    {[new Date(doc.created_at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }), formatBytes(doc.size_bytes), doc.subject_id ? subjectName.get(doc.subject_id) : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                {doc.text_source === "transcript" && <Badge variant="secondary">Transcript</Badge>}
              </div>
              {playing === doc.id && <InlinePlayer doc={doc} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function InlinePlayer({ doc }: { doc: DocumentSummary }) {
  const url = useQuery({ queryKey: qk.signedUrl("documents", doc.storage_path), queryFn: () => signedUrl(getSupabase(), doc.storage_path, 3600), staleTime: 50 * 60_000 });
  if (url.isError) return <p className="mt-2 text-xs text-destructive">This recording couldn&apos;t be loaded.</p>;
  if (!url.data) return <Skeleton className="mt-2 h-10" />;
  return <audio controls autoPlay src={url.data} className="mt-3 w-full" preload="auto" />;
}
