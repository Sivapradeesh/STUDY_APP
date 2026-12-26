import {
  ArrowDownUp,
  Droplets,
  FileArchive,
  FileImage,
  FileOutput,
  FileText,
  FileType2,
  Files,
  Hash,
  Highlighter,
  ImagePlus,
  type LucideIcon,
  RotateCw,
  Scissors,
  Trash2,
} from "lucide-react";

export type ToolInput = "pdf" | "pdfs" | "images" | "office" | "pdf-server";

export type ToolDef = {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  input: ToolInput;
  group: "create" | "organise" | "edit" | "convert";
  /** History operation name (lowercase letters and underscores). */
  operation: string;
};

export const PDF_TOOLS: ToolDef[] = [
  { id: "images-to-pdf", title: "Images to PDF", description: "Turn one or many photos or screenshots into a single PDF.", icon: ImagePlus, input: "images", group: "create", operation: "images_to_pdf" },
  { id: "merge", title: "Merge PDFs", description: "Join several PDFs into one, in the order you choose.", icon: Files, input: "pdfs", group: "create", operation: "merge" },
  { id: "split", title: "Split PDF", description: "Cut a PDF into parts by page ranges, every few pages, or one file per page.", icon: Scissors, input: "pdf", group: "organise", operation: "split" },
  { id: "organize", title: "Reorder pages", description: "Drag pages into a new order, rotate or remove them.", icon: ArrowDownUp, input: "pdf", group: "organise", operation: "organize" },
  { id: "rotate", title: "Rotate pages", description: "Turn some or all pages a quarter turn at a time.", icon: RotateCw, input: "pdf", group: "organise", operation: "rotate" },
  { id: "delete-pages", title: "Delete pages", description: "Remove the pages you don't need.", icon: Trash2, input: "pdf", group: "organise", operation: "delete_pages" },
  { id: "extract", title: "Extract pages", description: "Copy chosen pages into a new PDF.", icon: FileOutput, input: "pdf", group: "organise", operation: "extract" },
  { id: "compress", title: "Compress PDF", description: "Make a PDF smaller to share or upload.", icon: FileArchive, input: "pdf", group: "edit", operation: "compress" },
  { id: "watermark", title: "Add watermark", description: "Stamp text such as DRAFT or your name across the pages.", icon: Droplets, input: "pdf", group: "edit", operation: "watermark" },
  { id: "page-numbers", title: "Add page numbers", description: "Number the pages, with the style and position you like.", icon: Hash, input: "pdf", group: "edit", operation: "page_numbers" },
  { id: "annotate", title: "Annotate & highlight", description: "Highlight, draw and add text notes on pages.", icon: Highlighter, input: "pdf", group: "edit", operation: "annotate" },
  { id: "pdf-to-images", title: "PDF to images", description: "Save pages as JPG or PNG pictures.", icon: FileImage, input: "pdf", group: "convert", operation: "pdf_to_images" },
  { id: "pdf-to-text", title: "PDF to text", description: "Copy out the text of a PDF.", icon: FileText, input: "pdf", group: "convert", operation: "pdf_to_text" },
  { id: "office-to-pdf", title: "Word, PowerPoint, Excel to PDF", description: "Convert DOCX, PPTX or XLSX files into PDF.", icon: FileType2, input: "office", group: "convert", operation: "office_to_pdf" },
  { id: "pdf-to-word", title: "PDF to Word", description: "Convert a PDF into an editable DOCX file.", icon: FileText, input: "pdf-server", group: "convert", operation: "pdf_to_docx" },
  { id: "pdf-to-powerpoint", title: "PDF to PowerPoint", description: "Convert a PDF into a PPTX presentation.", icon: FileType2, input: "pdf-server", group: "convert", operation: "pdf_to_pptx" },
];

/** Tools that run on a conversion server rather than in the browser. */
export const SERVER_TOOLS: Record<string, "pdf" | "docx" | "pptx"> = {
  "office-to-pdf": "pdf",
  "pdf-to-word": "docx",
  "pdf-to-powerpoint": "pptx",
};

export const TOOL_GROUPS: { id: ToolDef["group"]; title: string }[] = [
  { id: "create", title: "Create" },
  { id: "organise", title: "Organise pages" },
  { id: "edit", title: "Edit" },
  { id: "convert", title: "Convert" },
];

export function getTool(id: string): ToolDef | undefined {
  return PDF_TOOLS.find((t) => t.id === id);
}

export function toolHref(id: string, documentId?: string | null) {
  return `/pdf-tools/${id}${documentId ? `?document=${documentId}` : ""}`;
}
