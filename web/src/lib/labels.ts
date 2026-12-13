import type { QuestionType, SessionStatus } from "./types";

export const STATUS_LABELS: Record<SessionStatus, string> = {
  draft: "Brouillon",
  live: "En cours",
  ended: "Terminée",
};

export const STATUS_STYLES: Record<SessionStatus, string> = {
  draft: "bg-slate-100 text-slate-700",
  live: "bg-green-100 text-green-800",
  ended: "bg-amber-100 text-amber-800",
};

export const TYPE_LABELS: Record<QuestionType, string> = {
  qcm: "QCM",
  poll: "Sondage",
  wordcloud: "Nuage de mots",
  open: "Question ouverte",
};

/** Seuls ces types demandent une liste d'options. */
export const TYPES_WITH_OPTIONS: QuestionType[] = ["qcm", "poll"];
