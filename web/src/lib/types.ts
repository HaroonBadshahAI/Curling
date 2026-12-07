// Shared data model (client + server).

export type ProjectStatus =
  | "preparing"   // upload received, building preview / waveform
  | "needs_script"// media ready, waiting for the narration script
  | "aligning"    // syncing script to voice
  | "ready"       // captions available
  | "error";

export interface MediaInfo {
  originalName: string;
  originalFile: string;   // file name inside the project folder
  size: number;
  duration: number;       // seconds
  width: number;          // display width (rotation applied)
  height: number;
  fps: number;
  hasAudio: boolean;
}

export interface Word {
  id: string;
  text: string;       // displayed text (editable)
  start: number;      // seconds
  end: number;        // seconds
  line: number;       // script line the word came from
  accentColor?: string;
  confidence: number; // 0..1 – low values are flagged for review
}

export type CaptionPosition = "top" | "middle" | "bottom";
export type HighlightMode = "none" | "color" | "box" | "underline";

export interface CaptionStyle {
  motion?: "none" | "pop" | "rise" | "reveal" | "cut" | "dissolve";
  fontFamily: string;
  fontWeight: number;
  fontSize: number;        // % of video height
  uppercase: boolean;
  textColor: string;
  highlightMode: HighlightMode;
  highlightColor: string;
  background: boolean;     // dark box behind each caption
  backgroundColor: string;
  backgroundOpacity: number; // 0..1
  position: CaptionPosition;
  offsetY: number;         // % of height from the chosen edge
  maxWordsPerCaption: number;
  maxCharsPerLine: number;
  shadow: boolean;
}

export interface JobState {
  type: "prepare" | "align" | "render";
  stage: string;
  progress: number;        // 0..100
  error?: string;
  startedAt: number;
}

export interface RenderInfo {
  file: string;
  createdAt: number;
  size: number;
}

export interface Project {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  status: ProjectStatus;
  error?: string;
  media: MediaInfo;
  script: string;
  words: Word[];
  breaks: string[];        // word ids that start a new caption
  style: CaptionStyle;
  job?: JobState | null;
  renderJob?: JobState | null;
  render?: RenderInfo | null;
  alignment?: { engine: string; elapsed: number; wordsPerMinute: number; alignedAt: number } | null;
}

export type ProjectSummary = Pick<Project, "id" | "name" | "createdAt" | "updatedAt" | "status"> & {
  duration: number;
  width: number;
  height: number;
  wordCount: number;
  job?: JobState | null;
};

export interface CaptionPage {
  id: string;            // id of first word
  index: number;
  words: Word[];
  start: number;
  end: number;
}

export const LIMITS = {
  maxDurationSec: 90,
  maxUploadBytes: 2 * 1024 * 1024 * 1024, // 2 GB
  maxScriptChars: 6000,
  acceptedExtensions: [".mp4", ".mov", ".m4v", ".webm", ".mkv"],
};

export const DEFAULT_STYLE: CaptionStyle = {
  motion: "none",
  fontFamily: "Inter Display",
  fontWeight: 800,
  fontSize: 4.2,
  uppercase: false,
  textColor: "#FFFFFF",
  highlightMode: "box",
  highlightColor: "#FF6A1A",
  background: true,
  backgroundColor: "#121214",
  backgroundOpacity: 0.82,
  position: "bottom",
  offsetY: 18,
  maxWordsPerCaption: 5,
  maxCharsPerLine: 22,
  shadow: true,
};
