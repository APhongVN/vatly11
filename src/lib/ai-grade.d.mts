export declare const ERROR_TAG_LABELS: Record<string, string>;
export declare const DEFAULT_RUBRIC_TEXT: string;
export function roundToHalf(value: number): number;
export function normalizeGradeResult(parsed: unknown): {
  score: number;
  feedback: string;
  strengths: string;
  weaknesses: string;
  model_answer: string;
  criteria: Array<{ name: string; earned: number; max: number; note: string }>;
  error_tags: string[];
  confidence: "high" | "medium" | "low";
} | null;
export function describeErrorTag(tag: string): string;
export function detectInjectionHint(text: string): boolean;
export function normalizePromptText(text: unknown, fallback?: string): string;
