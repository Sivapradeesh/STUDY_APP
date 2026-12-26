import type { JSONContent } from "@tiptap/react";

/** Starting layouts for new text notes. Text is placeholder headings only, never sample data. */
export type NoteTemplateId = "blank" | "lecture" | "cornell" | "lab" | "assignment";

const h = (level: 1 | 2 | 3, text: string): JSONContent => ({ type: "heading", attrs: { level }, content: [{ type: "text", text }] });
const p = (text?: string): JSONContent => (text ? { type: "paragraph", content: [{ type: "text", text }] } : { type: "paragraph" });
const bullets = (count: number): JSONContent => ({
  type: "bulletList",
  content: Array.from({ length: count }, () => ({ type: "listItem", content: [p()] })),
});
const tasks = (count: number): JSONContent => ({
  type: "taskList",
  content: Array.from({ length: count }, () => ({ type: "taskItem", attrs: { checked: false }, content: [p()] })),
});
const labelled = (label: string): JSONContent => ({
  type: "paragraph",
  content: [{ type: "text", marks: [{ type: "bold" }], text: `${label}: ` }],
});
const cell = (type: "tableHeader" | "tableCell", text?: string): JSONContent => ({ type, content: [p(text)] });

export const NOTE_TEMPLATES: { id: NoteTemplateId; name: string; description: string; content: () => JSONContent | null }[] = [
  { id: "blank", name: "Blank", description: "An empty page", content: () => null },
  {
    id: "lecture",
    name: "Lecture",
    description: "Topic, key points, examples and questions",
    content: () => ({
      type: "doc",
      content: [labelled("Date"), labelled("Lecturer"), h(2, "Topic"), p(), h(2, "Key points"), bullets(3), h(2, "Examples"), p(), h(2, "Questions to follow up"), tasks(2), h(2, "Summary"), p()],
    }),
  },
  {
    id: "cornell",
    name: "Cornell",
    description: "Cues beside notes, with a summary underneath",
    content: () => ({
      type: "doc",
      content: [
        labelled("Topic"),
        labelled("Date"),
        {
          type: "table",
          content: [
            { type: "tableRow", content: [cell("tableHeader", "Cues and questions"), cell("tableHeader", "Notes")] },
            { type: "tableRow", content: [cell("tableCell"), cell("tableCell")] },
            { type: "tableRow", content: [cell("tableCell"), cell("tableCell")] },
          ],
        },
        h(2, "Summary"),
        p(),
      ],
    }),
  },
  {
    id: "lab",
    name: "Lab record",
    description: "Aim, apparatus, procedure, observations, result",
    content: () => ({
      type: "doc",
      content: [
        labelled("Experiment no."),
        labelled("Date"),
        h(2, "Aim"),
        p(),
        h(2, "Apparatus / software"),
        bullets(2),
        h(2, "Theory"),
        p(),
        h(2, "Procedure"),
        { type: "orderedList", content: [1, 2, 3].map(() => ({ type: "listItem", content: [p()] })) },
        h(2, "Observations"),
        {
          type: "table",
          content: [
            { type: "tableRow", content: [cell("tableHeader", "No."), cell("tableHeader", "Reading"), cell("tableHeader", "Result")] },
            { type: "tableRow", content: [cell("tableCell"), cell("tableCell"), cell("tableCell")] },
          ],
        },
        h(2, "Result"),
        p(),
      ],
    }),
  },
  {
    id: "assignment",
    name: "Assignment",
    description: "Question, plan, answer and references",
    content: () => ({
      type: "doc",
      content: [labelled("Due"), labelled("Submit to"), h(2, "Question"), p(), h(2, "Plan"), tasks(3), h(2, "Answer"), p(), h(2, "References"), bullets(2)],
    }),
  },
];
