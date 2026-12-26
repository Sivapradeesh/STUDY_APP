/**
 * Module availability. A module appears in navigation, quick actions and search
 * only once it is fully built and working, so there are never dead buttons.
 * Modules that need an external service (AI, office conversion, transcription)
 * report missing configuration at runtime instead of pretending to work.
 */
export const features = {
  dashboard: true,
  subjects: true,
  notes: true,
  focus: true,
  documents: true,
  pdfTools: true,
  scanner: true,
  ai: true,
  planner: true,
  flashcards: false,
  practice: false,
  analytics: false,
  journal: false,
  bookmarks: false,
  recordings: false,
  trash: true,
  settings: true,
} as const;

export type FeatureKey = keyof typeof features;

export function isEnabled(key: FeatureKey): boolean {
  return features[key];
}
