export type SessionStatus = "draft" | "live" | "ended";
export type QuestionType = "qcm" | "poll" | "wordcloud" | "open";

export interface LiveSession {
  id: number;
  title: string;
  code: string;
  status: SessionStatus;
  createdAt: string;
  questionCount: number;
}

export interface Question {
  id: number;
  sessionId: number;
  type: QuestionType;
  text: string;
  options: string[];
  position: number;
  status: string;
}
