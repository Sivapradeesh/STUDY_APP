import {
  FilePlus2,
  FileUp,
  FolderPlus,
  Layers,
  NotebookPen,
  Play,
  ScanLine,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

import { features, type FeatureKey } from "./features";

export type QuickAction = {
  id: string;
  title: string;
  description: string;
  href: string;
  icon: LucideIcon;
  feature: FeatureKey;
  tone: "primary" | "ember" | "indigo" | "rose" | "amber" | "sky" | "violet";
};

const ALL_QUICK_ACTIONS: QuickAction[] = [
  { id: "start-studying", title: "Start studying", description: "Begin a focus session", href: "/focus", icon: Play, feature: "focus", tone: "primary" },
  { id: "create-subject", title: "Create subject", description: "Add a subject or course", href: "/subjects?new=subject", icon: FolderPlus, feature: "subjects", tone: "indigo" },
  { id: "create-note", title: "Create note", description: "Typed or handwritten", href: "/notes?new=1", icon: NotebookPen, feature: "notes", tone: "amber" },
  { id: "upload-document", title: "Upload document", description: "PDF, Office, images", href: "/documents?upload=1", icon: FileUp, feature: "documents", tone: "sky" },
  { id: "scan-document", title: "Scan document", description: "Camera to PDF", href: "/scan", icon: ScanLine, feature: "scanner", tone: "rose" },
  { id: "create-pdf", title: "Create PDF", description: "From images or files", href: "/pdf-tools/images-to-pdf", icon: FilePlus2, feature: "pdfTools", tone: "violet" },
  { id: "review-flashcards", title: "Review flashcards", description: "Cards due for revision", href: "/flashcards/study", icon: Layers, feature: "flashcards", tone: "indigo" },
  { id: "ask-ai", title: "Ask AI", description: "Explain, summarise, quiz", href: "/ai", icon: Sparkles, feature: "ai", tone: "ember" },
];

/** Only actions whose module is built and enabled, so every button works. */
export const quickActions = ALL_QUICK_ACTIONS.filter((action) => features[action.feature]);
