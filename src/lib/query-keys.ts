/** Every TanStack Query key in one place, so mutations invalidate the right data. */
export const qk = {
  profile: ["profile"] as const,
  preferences: ["preferences"] as const,
  avatarUrl: (path: string | null | undefined) => ["avatar-url", path ?? null] as const,

  subjectGroups: ["subject-groups"] as const,
  subjects: ["subjects"] as const,
  subject: (id: string) => ["subjects", id] as const,
  folders: (subjectId: string) => ["folders", subjectId] as const,
  allFolders: ["folders"] as const,

  notes: ["notes"] as const,
  notesIn: (scope: { subjectId?: string | null; folderId?: string | null }) =>
    ["notes", "in", scope.subjectId ?? null, scope.folderId ?? null] as const,
  note: (id: string) => ["notes", "detail", id] as const,
  notePages: (noteId: string) => ["note-pages", noteId] as const,
  noteVersions: (noteId: string) => ["note-versions", noteId] as const,

  documents: ["documents"] as const,
  documentsIn: (scope: { subjectId?: string | null; folderId?: string | null }) =>
    ["documents", "in", scope.subjectId ?? null, scope.folderId ?? null] as const,
  document: (id: string) => ["documents", "detail", id] as const,
  storageUsage: ["storage-usage"] as const,
  signedUrl: (bucket: string, path: string) => ["signed-url", bucket, path] as const,

  sessions: ["study-sessions"] as const,
  activeSession: ["study-sessions", "active"] as const,
  goals: ["study-goals"] as const,
  stats: (key: string) => ["stats", key] as const,

  tasks: ["tasks"] as const,
  exams: ["exams"] as const,
  notifications: ["notifications"] as const,

  decks: ["flashcard-decks"] as const,
  deck: (id: string) => ["flashcard-decks", id] as const,
  cards: (deckId: string) => ["flashcards", deckId] as const,
  dueCards: ["flashcards", "due"] as const,

  practiceTests: ["practice-tests"] as const,
  practiceTest: (id: string) => ["practice-tests", id] as const,

  conversations: ["ai-conversations"] as const,
  messages: (conversationId: string) => ["ai-messages", conversationId] as const,

  journal: ["journal"] as const,
  bookmarks: ["bookmarks"] as const,
  conversions: ["conversion-history"] as const,
  trash: ["trash"] as const,
  achievements: ["achievements"] as const,
  search: (q: string) => ["search", q] as const,
  integrations: ["integrations"] as const,
};
