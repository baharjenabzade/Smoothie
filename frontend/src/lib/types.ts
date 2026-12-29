export type Part = 1 | 2 | 3;

export interface User {
  id: number;
  name: string;
  email: string;
  target_band: number;
  exam_date: string | null;
  created_at: string;
  exam_type?: "academic" | "general" | null;
  weak_skill?: string | null;
  level_cefr?: CefrLevel | null;
  onboarded_at?: string | null;
  plan: string;
  bio: string;
  avatar?: string;
  discoverable: boolean;
  show_band: boolean;
  is_admin: boolean;
  has_password: boolean;
  open_beta?: boolean;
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
// levels are missing on feedback made before they were added
export interface VocabUpgrade { original: string; original_level?: CefrLevel; upgrade: string; level?: CefrLevel; type: string; meaning: string; example: string }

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
  lexical_profile?: LexicalProfile;
  model_answer: string;
  model_band?: number;
  model_check?: BandCheck;
  model_criteria?: { criterion: "fluency_coherence" | "lexical_resource" | "grammar"; how: string }[];
  follow_up_questions: string[];
  limitations: string;
  compare?: AnswerCompare;
  auto_cards?: number;
}

export interface BandCheck {
  overall: number | null;
  fluency_coherence?: number;
  lexical_resource?: number;
  grammar?: number;
  note: string;
}

export type CompareKey = "overall" | "fluency_coherence" | "lexical_resource" | "grammar" | "pronunciation";
/** Bands by name: Speaking and Writing have different criteria. */
export interface AnswerCompare {
  previous_id: number;
  before: Partial<Record<CompareKey | WritingCriterion, number>>;
  after: Partial<Record<CompareKey | WritingCriterion, number>>;
  corrections: { original: string; corrected: string; status: "fixed" | "repeated" | "rephrased" }[];
  fixed: number;
  repeated: number;
}
export interface SpeakingMetrics {
  words: number; fillers: number; duration_seconds?: number; wpm?: number; pauses?: number; long_pauses?: number;
}

export type HighlightKind = "collocation" | "grammar" | "linking" | "idiom";
export interface Highlight { start: number; end: number; kind: HighlightKind }
export interface HighlightedAnswer {
  answer_id: number; session_id: number; question_text: string; part: number; model_answer: string;
  target_band: number; highlights: Highlight[]; created_at: string;
}

export interface AnswerOut {
  id: number;
  session_id: number;
  helpful?: boolean | null;
  question: QuestionOut;
  text: string;
  input_mode: string;
  overall_band: number;
  fluency_coherence: number;
  lexical_resource: number;
  grammar: number;
  pronunciation: number | null;
  feedback: Feedback;
  highlights: Highlight[];
  retry_of_id?: number | null;
  metrics?: SpeakingMetrics | null;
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
  today?: TodayPlan;
  /** only in the last two weeks before the exam */
  exam_review?: { days_left: number; items: ReviewItem[] } | null;
  overall: { band: number | null; from: number };
  skills: Record<SkillName, { band: number | null; count: number; history: number[]; last: string | null }>;
  recent_work: RecentWork[];
}
export type ReviewItem =
  | { kind: "spelling"; skill: SkillName; words: { given: string; answer: string }[] }
  | { kind: "question_type"; skill: SkillName; type: string; correct: number; total: number }
  | { kind: "grammar"; skill: SkillName; category: string; count: number; example: { original: string; correction: string } };
export type SkillName = "speaking" | "writing" | "reading" | "listening";
export interface RecentWork {
  kind: SkillName; id: number; title: string; band: number | null; created_at: string;
  part?: Part; count?: number; task?: number; mode?: string; score?: number; total?: number; slug?: string;
}
export interface TodayItem { kind: "practice" | "drill" | "vocab" | "shadow"; minutes: number; done: boolean; part?: Part; category?: string; answer_id?: number }
export interface TodayPlan { days_left: number | null; phase: "exam_day" | "final" | "build" | "steady"; items: TodayItem[]; minutes: number; done: number }

export interface GrammarPattern {
  category: string;
  count: number;
  sources?: Partial<Record<"speaking" | "writing", number>>;
  examples: { original: string; correction: string; explanation: string; answer_id: number | null; created_at: string;
    source?: "speaking" | "writing"; writing_answer_id?: number | null }[];
}
export interface QuestionTypeStat {
  skill: "reading" | "listening"; type: "tfng" | "ynng" | "choice" | "gap" | "match" | "other";
  correct: number; total: number; accuracy: number;
  examples: { n: number; question: string; given: string; answer: string; explain: string; test: string; created_at: string }[];
}
export interface CoachState {
  report: {
    summary: string; focus: { skill: SkillName; title: string; why: string; practice: string }[];
    /** 7-day study plan built on the focus items (reports made before coach-2.0 have none) */
    plan?: { day: number; skill: SkillName | "grammar" | "vocabulary"; task: string; minutes: number; focus: number }[];
    language: string; created_at: string;
  } | null;
  next_at: string | null;
  ready: boolean;
}

export interface Insights {
  answers: number;
  patterns: GrammarPattern[];
  criteria_all: Record<Criterion, number> | null;
  criteria_recent: Record<Criterion, number> | null;
  parts: Record<string, { band: number; count: number }>;
  top_topics: { title: string; count: number }[];
  recommendations: Recommendation[];
  speaking?: SpeakingPoint[];
  writing_criteria?: (Record<WritingCriterion, number> & { count: number }) | null;
  question_types?: QuestionTypeStat[];
}
export interface SpeakingPoint {
  answer_id: number; created_at: string; wpm: number | null; fillers_per_min: number | null; long_pauses: number | null;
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
  level: CefrLevel | "";
  mastery: number;
  created_at: string;
}

export type CefrLevel = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
/** The CEFR level of the learner's own words, from the AI examiner (answers marked before this have none). */
export interface LexicalProfile { level: CefrLevel; next_level: CefrLevel; summary: string; words: { word: string; level: CefrLevel }[] }
export const CEFR_LEVELS: CefrLevel[] = ["A1", "A2", "B1", "B2", "C1", "C2"];

export interface Deck { id: number; name: string; item_ids: number[]; created_at: string; last_studied: string | null }

export interface VocabPage { items: VocabItem[]; total: number; topics: string[] }

export interface GenerateResult {
  items: (Omit<VocabItem, "id" | "topic" | "source" | "created_at" | "mastery"> & { saved_id: number | null; duplicate: boolean })[];
}

// ===== v2 =====
export interface DictPhonetic { text: string; audio: string; accent: "uk" | "us" | "au" | "" }
export interface DictMeaning { part_of_speech: string; definitions: { definition: string; example: string }[]; synonyms: string[]; antonyms: string[] }
export interface DictEnrichment {
  level: "A1" | "A2" | "B1" | "B2" | "C1" | "C2"; entry_type: VocabType; is_collocation: boolean; meaning: string;
  collocations: string[]; speaking_example: string; usage_register: string;
  word_family?: { word: string; pos: "noun" | "verb" | "adjective" | "adverb"; level: DictEnrichment["level"] }[];
}
export interface DictResult {
  word: string; found: boolean;
  dictionary: { phonetics: DictPhonetic[]; meanings: DictMeaning[]; source_url: string; license: string } | null;
  enrichment: DictEnrichment | null; enrichment_status: "ok" | "unavailable" | "quota_reached" | "pending";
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
  body: ContentSection[]; expressions: { phrase: string; meaning: string; level?: Level; synonyms?: string[]; meaning_fa?: string }[]; cue_question: QuestionOut | null;
}

export type QuotaKind = "text_evaluation" | "voice_evaluation" | "story_adapt" | "sample_answer" | "vocab_generate" | "dictionary_ai" | "writing_evaluation";
export interface Billing {
  plan: "free" | "premium"; premium_until: string | null; limits: Record<QuotaKind, number>;
  usage: Record<QuotaKind, number>; prices: { currency: string; periods: { months: number; price: number }[] }; payments_connected: boolean; open_beta?: boolean;
}
export interface Checkout { months: number; currency: string; price: number; discount_percent: number; total: number; payments_connected: boolean; provider?: string | null; status: string }

export interface Mission { key: string; period: "daily" | "weekly" | "once"; points: number; target: number; progress: number; claimed: boolean; ends_at: string | null }
export interface MissionsOverview {
  balance: number; missions: Mission[]; referral_code: string;
  referrals: { ref: string; kind: "referral" | "welcome"; friend: string | null; points: number; ready: boolean; claimed: boolean }[];
  rewards: { percent: number; points: number }[];
  ai_packs: { credits: number; points: number }[]; ai_credits: number;
  codes: { code: string; percent: number; expires_at: string; used: boolean }[];
  history: { kind: string; ref: string; points: number; created_at: string }[];
}

export interface PublicUser { id: number; name: string; bio: string; avatar?: string; target_band: number; band: number | null; shared_club?: boolean }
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
  parent_id: number | null; likes: number; dislikes: number; my_reaction: -1 | 0 | 1;
  /** top-level posts only: replies, oldest first */
  replies?: ClubPost[];
}
export type Reactions = Pick<ClubPost, "likes" | "dislikes" | "my_reaction">;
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

export interface PublicReview { id: number; name: string; rating: number; text: string; context: string; answers: number; created_at: string; updated_at: string; hidden?: boolean; user_id?: number }
export interface ReviewsOut { items: PublicReview[]; count: number; average: number | null }

export interface Suggestion { word: string; meaning: string; pos: string; level: CefrLevel | ""; level_estimated: boolean; source: "saved" | "curated" | "cached" | "dictionary" }

export interface MockQuestion { question_id: number; part: Part; text: string; cue_points: string[] }
export interface MockSummary {
  id: number; status: "in_progress" | "done"; overall_band: number | null;
  bands: Record<"fluency_coherence" | "lexical_resource" | "grammar" | "pronunciation", number> | null;
  created_at: string; finished_at: string | null;
}
export interface MockFeedback {
  is_relevant: boolean;
  criteria: Record<"fluency_coherence" | "lexical_resource" | "grammar" | "pronunciation", { band: number; comment: string }>;
  part_comments: Record<"1" | "2" | "3", string>;
  examiner_summary: string;
  strengths: string[]; priorities: string[];
  corrections: Correction[]; vocabulary_upgrades: VocabUpgrade[];
  pronunciation_issues: { word: string; issue: string; tip: string }[];
  transcripts: string[]; limitations: string;
  auto_cards?: number;
}
export interface MockDetail extends MockSummary {
  questions: MockQuestion[];
  feedback: MockFeedback | null;
  metrics: { answers: SpeakingMetrics[]; total: SpeakingMetrics } | null;
  model: string;
}
/** A time for a live mock test with the teacher. */
export interface MockSlot {
  id: number; starts_at: string; minutes: number; status: "open" | "held" | "booked" | "done"; held_until: string | null;
  bands: Record<"overall" | "fluency_coherence" | "lexical_resource" | "grammar" | "pronunciation", number> | null;
  link: string; file_name: string; evaluated_at: string | null;
}
export interface StudioMockSlot extends MockSlot { student: { id: number; name: string; email: string } | null; learned: boolean }
export interface MockBookings {
  price: number; currency: string; minutes: number; payments_connected: boolean; credits: number;
  open: Pick<MockSlot, "id" | "starts_at" | "minutes">[]; mine: MockSlot[];
}

export interface DrillItem { id: number; category: string; original: string; correction: string; explanation: string; source?: "speaking" | "writing" }

export type MemorableLevel = "realistic" | "vivid" | "wild";
export interface StoryPolishResult {
  body: string;
  highlights: (Highlight & { note: string })[];
  suggestions: { original: string; suggestion: string; why: string; kind: "grammar" | "vocabulary" | "collocation" | "detail" }[];
  improved: string; tips: string[]; level: MemorableLevel;
}
export interface MemorableResult {
  answer: string;
  memory_hook: string;
  key_phrases: { phrase: string; meaning: string }[];
  also_fits: string[];
  gaps: string[];
  references: string[];
  invented: boolean;
  band: number;
  check: BandCheck;
}

export type NotificationKind =
  | "partner_request" | "partner_accepted" | "room_invite" | "room_message" | "club_reply"
  | "discount" | "premium" | "referral_joined" | "news" | "teacher_note" | "exam_reminder" | "mock_booking";

export interface AppNotification {
  id: number;
  kind: NotificationKind;
  data: Record<string, string | number | null> & { items?: ReviewItem[] };
  title: string;
  body: string;
  link: string;
  created_at: string;
  read: boolean;
}

/* ---------- writing & exam simulator ---------- */
export interface WritingVisual { kind: "line" | "bar" | "pie" | "table"; title: string; unit: string; labels: string[]; series: { name: string; values: number[] }[] }
export interface WritingPrompt {
  id: string; task: 1 | 2; topic: string; prompt: string; instruction: string; min_words: number; minutes: number; visual?: WritingVisual; image_url?: string;
}
export type WritingCriterion = "task_response" | "coherence_cohesion" | "lexical_resource" | "grammar";
export interface WritingFeedback {
  is_relevant: boolean; criteria: Record<WritingCriterion, { band: number; comment: string }>; examiner_summary: string;
  strengths: string[]; priorities: string[];
  corrections: { original: string; corrected: string; explanation: string; natural_alternative: string }[];
  paragraph_notes: { paragraph: number; comment: string }[];
  vocabulary_upgrades: VocabUpgrade[];
  lexical_profile?: LexicalProfile;
  compare?: AnswerCompare;
  model_answer: string; limitations: string;
}
export interface WritingAnswer {
  id: number; prompt_id: string; task: 1 | 2; mode: "practice" | "exam"; word_count: number; seconds: number;
  overall_band: number; bands: Record<WritingCriterion, number>; created_at: string;
  helpful?: boolean | null;
  text?: string; feedback?: WritingFeedback; prompt?: WritingPrompt | null; highlights?: Highlight[];
}
export interface WritingHighlighted {
  answer_id: number; task: 1 | 2; prompt: string; model_answer: string; highlights: Highlight[]; created_at: string;
}
export type SimSkill = "reading" | "listening" | "writing";
export interface SimTestSummary { slug: string; skill: SimSkill; title: string; minutes: number; best_band: number | null }
export type PaperStatus = "open" | "locked" | "soon";
export interface SimPaper {
  id: string; series: "smoothie" | "cambridge"; book: number | null; number: number; title: string; free: boolean; status: PaperStatus;
  sections: Partial<Record<SimSkill, { slug: string; minutes: number; best_band: number | null }>>;
}
export interface SimQuestion { n: number; text: string; options?: string[] }
export interface TeacherNote {
  id: number; kind: "general" | "speaking" | "writing" | "mock" | "test"; item_id: number | null;
  page_id: number | null;  // the page it shows on: for Speaking the session, otherwise the same as item_id
  title: string; link: string; text: string; teacher: string; created_at: string;
  band: number | null;  // the teacher's own overall band for a speaking or writing answer
}
export interface MarkingCheck { compared: number; gap: number | null; helpful: number; not_helpful: number }
/** The learner's own note on a page; `page` is that page's path, `quote` the passage it points to
 * ("" for the whole page) and `nth` which copy of those words. */
export interface StickyNote { id: number; page: string; title: string; quote: string; nth: number; text: string; color: "peach" | "coral" | "violet"; created_at: string }
export interface StudentProfile {
  member: StudioMember; target: number; exam_date: string | null; exam_type: string | null; weak_skill: string | null; level: string | null;
  stats: Dashboard["stats"]; overall: Dashboard["overall"]; skills: Dashboard["skills"];
  growth: Record<SkillName | "mock", { date: string; band: number }[]>;
  patterns: GrammarPattern[]; criteria: Record<Criterion, number> | null; writing_criteria: Record<WritingCriterion, number> | null;
  question_types: QuestionTypeStat[];
  work: { kind: "speaking" | "writing" | "mock" | "test"; skill?: SkillName; id: number; title: string; band: number | null; created_at: string }[];
  notes: TeacherNote[];
}
export interface StudentWork {
  kind: "speaking" | "writing" | "mock" | "test"; student: string; notes: TeacherNote[];
  session?: SessionDetail; writing?: WritingAnswer; mock?: MockDetail;
  test?: { title: string; skill: SkillName; score: number; total: number; band: number; created_at: string;
    items: { n: number; given: string; correct: boolean; answer: string; explain: string; question: string }[] };
}
interface SiteTotals { visitors: number; views: number; signups: number }
export interface SiteError { id: number; source: "server" | "browser"; title: string; path: string; detail: string; count: number; first_seen: string; last_seen: string }
export interface SiteStats {
  today: SiteTotals; week: SiteTotals; month: SiteTotals;
  days: { day: string; visitors: number; views: number }[];
  pages: { name: string; count: number }[]; referrers: { name: string; count: number }[];
  errors: SiteError[]; alerts_on: boolean;
}
export interface StudioMember { id: number; name: string; email: string; premium: boolean; premium_until: string | null; created_at: string;
  waiting?: number }  // pieces of work without a teacher's comment; only in the Members list

export interface SimGroup {
  type: "tfng" | "ynng" | "choice" | "match" | "gap"; range: [number, number]; instructions: string; title?: string;
  questions?: SimQuestion[]; options?: string[]; option_keys?: string[]; lines?: string[]; image_url?: string;
}
export interface SimPart {
  title: string; instructions: string; groups: SimGroup[];
  passage?: { title: string; paragraphs: string[] }; script?: { voice: number; text: string }[]; audio_url?: string; audio_start?: number;
}
export interface SimTest {
  slug: string; skill: SimSkill; title: string; minutes: number; total?: number; parts?: SimPart[]; tasks?: WritingPrompt[];
}
export interface SimMark { n: number; given: string; correct: boolean; answer: string; explain: string }
export interface SimResult { id: number; score: number; total: number; band: number; items: SimMark[] }

export type QuizKind = "synonym" | "antonym" | "meaning";
export interface QuizQuestion { index: number; word: string; level: string; kind: QuizKind; options: string[] }
export interface QuizBoardRow { rank: number; name: string; score: number; correct: number; me: boolean }
export interface VocabQuizOverview {
  week: string; ends_at: string; total: number; players: number;
  attempt: { answered: number; score: number; correct: number; finished: boolean; rank: number | null } | null;
  leaderboard: QuizBoardRow[]; last_week: QuizBoardRow[];
}
export interface QuizStart { total: number; answered: number; score: number; question: QuizQuestion }
export interface QuizAnswerResult {
  correct: boolean; answer: string; meaning: string; points: number; score: number; correct_total: number;
  finished: boolean; next: QuizQuestion | null; rank: number | null; smoothie_points: number;
}

export type LevelSkill = "grammar" | "vocab" | "reading";
export interface LevelQuestion { id: string; level: CefrLevel; skill: LevelSkill; prompt: string; passage?: string; options: string[] }
export interface LevelResult {
  correct: number; total: number; level: CefrLevel; band_low: number; band_high: number; saved: boolean;
  skills: Record<LevelSkill, { correct: number; total: number }>;
}
export interface OnboardingIn {
  skip?: boolean; target_band?: number; exam_date?: string; exam_type?: "academic" | "general";
  weak_skill?: string; heard_from?: string; heard_other?: string;
}
