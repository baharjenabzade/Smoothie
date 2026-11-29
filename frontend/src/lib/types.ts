export type Part = 1 | 2 | 3;

export interface User {
  id: number;
  name: string;
  email: string;
  target_band: number;
  exam_date: string | null;
  created_at: string;
  plan: string;
  bio: string;
  discoverable: boolean;
  show_band: boolean;
  is_admin: boolean;
}

export interface Topic {
  id: number;
  slug: string;
  name_en: string;
  name_fa: string;
  cluster: string;
}

export interface PartCounts { p1: number; p2: number; p3: number }

export interface TopicDetail extends Topic {
  counts: PartCounts;
  related: string[];
}

export interface Cluster {
  key: string;
  name_en: string;
  name_fa: string;
  topics: TopicDetail[];
}

export interface QuestionOut {
  id: number;
  part: Part;
  text: string;
  cue_points: string[];
  topics: Topic[];
}

export interface QuestionDetail extends QuestionOut {
  related: QuestionOut[];
}

export interface Correction { original: string; corrected: string; explanation: string; natural_alternative: string }
export interface VocabUpgrade { original: string; upgrade: string; type: string; meaning: string; example: string }

export interface Feedback {
  is_relevant: boolean;
  feedback_language: "en" | "fa";
  criteria: {
    fluency_coherence: { band: number; comment: string };
    lexical_resource: { band: number; comment: string };
    grammar: { band: number; comment: string };
    pronunciation: { assessed: false } | { assessed: true; band: number; comment: string };
  };
  input_mode?: "text" | "voice";
  pronunciation_issues?: { word: string; issue: string; tip: string }[];
  references?: { title: string; source: string }[];
  strengths: string[];
  priorities: string[];
  corrections: Correction[];
  vocabulary_upgrades: VocabUpgrade[];
  model_answer: string;
  follow_up_questions: string[];
  limitations: string;
}

export interface AnswerOut {
  id: number;
  session_id: number;
  question: QuestionOut;
  text: string;
  input_mode: string;
  overall_band: number;
  fluency_coherence: number;
  lexical_resource: number;
  grammar: number;
  pronunciation: number | null;
  feedback: Feedback;
  provider: string;
  model: string;
  prompt_version: string;
  target_band: number;
  created_at: string;
}

export interface SessionSummary {
  id: number;
  part: Part;
  title: string;
  created_at: string;
  answer_count: number;
  average_band: number | null;
}

export interface SessionDetail extends SessionSummary {
  answers: AnswerOut[];
}

export type Criterion = "fluency_coherence" | "lexical_resource" | "grammar";

export type Recommendation =
  | { kind: "first_answer" }
  | { kind: "grammar"; category: string; count: number }
  | { kind: "part_untried"; part: Part }
  | { kind: "part_weak"; part: Part; band: number }
  | { kind: "criterion"; criterion: Criterion; band: number }
  | { kind: "vocab_review"; count: number }
  | { kind: "story_reuse"; count: number }
  | { kind: "story_create" };

export interface SeriesPoint { answer_id: number; session_id: number; date: string; band: number; part: Part }

export interface Dashboard {
  estimate: { current: number | null; previous: number | null; target: number; based_on: number };
  parts: Record<string, { band: number; count: number }>;
  criteria: Record<Criterion, number> | null;
  stats: { answers: number; sessions: number; average_band: number | null; vocabulary: number; this_week: number; streak_days: number };
  series: SeriesPoint[];
  recent_sessions: SessionSummary[];
  recommendations: Recommendation[];
  exam_date: string | null;
}

export interface GrammarPattern {
  category: string;
  count: number;
  examples: { original: string; correction: string; explanation: string; answer_id: number; created_at: string }[];
}

export interface Insights {
  answers: number;
  patterns: GrammarPattern[];
  criteria_all: Record<Criterion, number> | null;
  criteria_recent: Record<Criterion, number> | null;
  parts: Record<string, { band: number; count: number }>;
  top_topics: { title: string; count: number }[];
  recommendations: Recommendation[];
}

export interface Group {
  id: number;
  name: string;
  topics: Topic[];
  question_ids: number[];
  counts: PartCounts;
  updated_at: string;
}

export interface Story {
  id: number;
  title: string;
  body: string;
  topics: Topic[];
  matching_count: number;
  created_at: string;
  updated_at: string;
}

export interface StoryDetail extends Story {
  matches: { question: QuestionOut; practised: boolean }[];
}

export interface AdaptResult {
  adapted_answer: string;
  details_used: string[];
  details_not_fitting: string[];
  missing_information_questions: string[];
  tips: string[];
}

export type VocabType = "word" | "collocation" | "idiom" | "phrasal_verb" | "expression";

export interface VocabItem {
  id: number;
  term: string;
  type: VocabType;
  topic: string;
  meaning: string;
  example: string;
  usage_note: string;
  synonyms: string[];
  common_mistakes: string;
  source: "answer" | "suggestion" | "topic" | "manual";
  created_at: string;
}

export interface VocabPage { items: VocabItem[]; total: number; topics: string[] }

export interface GenerateResult {
  items: (Omit<VocabItem, "id" | "topic" | "source" | "created_at"> & { saved_id: number | null; duplicate: boolean })[];
}

// ===== v2 =====
export interface DictPhonetic { text: string; audio: string; accent: "uk" | "us" | "au" | "" }
export interface DictMeaning { part_of_speech: string; definitions: { definition: string; example: string }[]; synonyms: string[]; antonyms: string[] }
export interface DictEnrichment {
  level: "A1" | "A2" | "B1" | "B2" | "C1" | "C2"; entry_type: VocabType; is_collocation: boolean; meaning: string;
  collocations: string[]; speaking_example: string; usage_register: string;
}
export interface DictResult {
  word: string; found: boolean;
  dictionary: { phonetics: DictPhonetic[]; meanings: DictMeaning[]; source_url: string; license: string } | null;
  enrichment: DictEnrichment | null; enrichment_status: "ok" | "unavailable" | "quota_reached";
  curated: CuratedWord | null;
}

export type ContentKind = "story" | "audiobook" | "podcast" | "reader";
export type Level = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
export interface ContentSummary {
  id: number; slug: string; kind: ContentKind; level: Level; title: string; summary: string; minutes: number;
  source: "original" | "external"; external_url: string; attribution: string; topics: Topic[]; completed: boolean;
}
export interface ContentSection { title: string; paragraphs?: string[]; lines?: { speaker: string; text: string }[] }
export interface ContentDetail extends ContentSummary {
  body: ContentSection[]; expressions: { phrase: string; meaning: string }[]; cue_question: QuestionOut | null;
}

export type QuotaKind = "text_evaluation" | "voice_evaluation" | "story_adapt" | "vocab_generate" | "dictionary_ai";
export interface Billing {
  plan: "free" | "premium"; premium_until: string | null; limits: Record<QuotaKind, number> | null;
  usage: Record<QuotaKind, number>; prices: { currency: string; monthly: number; yearly: number }; payments_connected: boolean;
}
export interface PublicPlans { currency: string; monthly: number; yearly: number; free_limits: Record<QuotaKind, number>; payments_connected: boolean }
export interface Checkout { interval: string; currency: string; price: number; discount_percent: number; total: number; payments_connected: boolean; status: string }

export interface Mission { key: string; period: "daily" | "weekly" | "once"; points: number; target: number; progress: number; claimed: boolean; ends_at: string | null }
export interface MissionsOverview {
  balance: number; missions: Mission[]; referral_code: string;
  referrals: { ref: string; kind: "referral" | "welcome"; friend: string | null; points: number; ready: boolean; claimed: boolean }[];
  rewards: { percent: number; points: number }[];
  codes: { code: string; percent: number; expires_at: string; used: boolean }[];
  history: { kind: string; ref: string; points: number; created_at: string }[];
}

export interface PublicUser { id: number; name: string; bio: string; target_band: number; band: number | null; shared_club?: boolean }
export interface Club {
  id: number; slug: string; name: string; description: string; focus: string; band_min: number; band_max: number;
  is_official: boolean; member_count: number; is_member: boolean; role: "owner" | "member" | null; created_at: string;
}
export interface RoomSummary {
  id: number; title: string; club_id: number | null; status: "open" | "closed"; scheduled_at: string | null; created_at: string;
  member_count: number; is_member: boolean; host: PublicUser | null; is_host: boolean; online: number;
}
export interface ClubDetail extends Club { members: PublicUser[]; rooms: RoomSummary[] }
export interface ClubPost {
  id: number; body: string; author: PublicUser | null; mine: boolean; created_at: string;
  shared: { question: string; part: Part; band: number; text: string; input_mode: string } | null;
}
export interface RoomDetail extends RoomSummary { members: PublicUser[]; question: QuestionOut | null; online_ids: number[] }
export interface RoomMessage {
  id: number; room_id: number; kind: "text" | "voice" | "system"; body: string; author: PublicUser | null; mine: boolean;
  audio_url: string | null; duration: number; created_at: string;
}
export interface PartnerItem { request_id: number; user: PublicUser; message: string; created_at: string }
export interface PartnersOut { partners: PartnerItem[]; incoming: PartnerItem[]; sent: PartnerItem[] }

// ===== v3: content studio =====
export interface CuratedWord {
  id: number; word: string; part_of_speech: string; ipa: string; level: string; entry_type: VocabType; meaning: string;
  meaning_fa: string; examples: string[]; synonyms: string[]; antonyms: string[]; collocations: string[]; notes: string;
  source: string; updated_at: string;
}
export interface StudioQuestion { id: number; part: Part; text: string; cue_points: string[]; source: string; is_active: boolean; topics: Topic[] }
export interface StudioContent {
  id: number; slug: string; kind: ContentKind; level: Level; title: string; summary: string; minutes: number; source: string;
  external_url: string; attribution: string; cue_question_id: number | null; topics: Topic[]; body_text: string; expressions_text: string;
}
export interface StudioDoc { id: number; title: string; kind: string; source: string; part: number | null; is_active: boolean; chunks: number; characters: number; updated_at: string; text?: string }
export interface ImportResult {
  dry_run: boolean; valid: number; duplicates?: number; updated?: number;
  errors: { row: number; message: string; text: string }[]; preview: Record<string, unknown>[];
}
export interface StudioOverview { questions: number; questions_inactive: number; question_sources: { source: string; count: number }[]; words: number; content: number; docs: number; chunks: number }
export interface RagHit { chunk_id: number; doc_id: number; title: string; source: string; kind: string; text: string; score: number }
