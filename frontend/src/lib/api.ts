import type {
  Reactions, StickyNote,
  MemorableLevel, StoryPolishResult, MemorableResult, AppNotification,
  DrillItem, MockBookings, MockSlot, MockDetail, MockSummary, StudioMockSlot,
  CefrLevel, CuratedWord, Deck, Suggestion, Highlight, HighlightedAnswer, PublicReview, ReviewsOut, ImportResult, RagHit, StudioContent, StudioDoc, StudioOverview, StudioQuestion,
  AdaptResult, AnswerOut, Billing, Checkout, Club, ClubDetail, ClubPost, Cluster, ContentDetail, ContentSummary, Dashboard,
  DictResult, GenerateResult, CoachState, Group, Insights, MissionsOverview, PartnersOut, PublicUser, QuestionDetail,
  MarkingCheck, SimMark, SimResult, SimTest, SimPaper, WritingAnswer, WritingHighlighted, WritingPrompt,
  QuestionOut, RoomDetail, RoomMessage, RoomSummary, SessionDetail, SessionSummary, Story, StoryDetail, User, VocabItem, VocabPage, QuizAnswerResult, QuizStart, VocabQuizOverview, LevelQuestion, LevelResult, OnboardingIn, StudioMember, SiteStats, StudentProfile, StudentWork, TeacherNote } from "./types";

export class ApiError extends Error {
  status: number;
  code: string;
  fields: Record<string, string>;
  retryable: boolean;
  constructor(status: number, code: string, message: string, fields: Record<string, string> = {}, retryable = true) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.retryable = retryable;
  }
}

let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

/** Where a Premium limit leads: the app shell sends the learner to the pricing page. */
export type Upgrade = "quota_reached" | "premium_required";
let onUpgrade: ((why: Upgrade) => void) | null = null;
export function setUpgradeHandler(fn: typeof onUpgrade) {
  onUpgrade = fn;
}

type Query = Record<string, string | number | boolean | undefined | null | (string | number)[]>;

function qs(params?: Query): string {
  if (!params) return "";
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v)) v.forEach((x) => sp.append(k, String(x)));
    else sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

async function request<T>(method: string, path: string, body?: unknown, query?: Query, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}${qs(query)}`, {
      method,
      credentials: "same-origin",
      headers: body !== undefined && !(body instanceof FormData) ? { "Content-Type": "application/json" } : undefined,
      body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError(0, "network", "Can't reach the server. Check your connection and try again.");
  }
  if (res.status === 204) return undefined as T;
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    /* non-JSON */
  }
  if (!res.ok) {
    const d = data?.detail;
    const err = typeof d === "object" && d
      ? new ApiError(res.status, d.code ?? "error", d.message ?? "Something went wrong.", d.fields ?? {}, d.retryable ?? true)
      : new ApiError(res.status, "error", typeof d === "string" ? d : "Something went wrong. Try again.");
    if (res.status === 401 && path !== "/auth/login" && path !== "/auth/me") onUnauthorized?.();
    if (err.code === "quota_reached" || err.code === "premium_required") onUpgrade?.(err.code);
    throw err;
  }
  return data as T;
}

const get = <T,>(p: string, q?: Query, s?: AbortSignal) => request<T>("GET", p, undefined, q, s);
const post = <T,>(p: string, b?: unknown) => request<T>("POST", p, b ?? {});
const put = <T,>(p: string, b: unknown) => request<T>("PUT", p, b);
const patch = <T,>(p: string, b: unknown) => request<T>("PATCH", p, b);
const del = (p: string) => request<void>("DELETE", p);
const form = <T,>(p: string, f: FormData) => request<T>("POST", p, f);

export const api = {
  health: () => get<{ status: string; ai_configured: boolean }>("/health"),
  // auth
  me: () => get<User>("/auth/me"),
  login: (email: string, password: string) => post<User>("/auth/login", { email, password }),
  authProviders: () => get<{ google_client_id: string | null; password_reset: boolean }>("/auth/providers"),
  forgotPassword: (email: string) => post<void>("/auth/forgot", { email }),
  resetPassword: (token: string, new_password: string) => post<User>("/auth/reset", { token, new_password }),
  googleSignIn: (credential: string, ref?: string | null) => post<User>("/auth/google", { credential, ref: ref || undefined }),
  register: (name: string, email: string, password: string, ref?: string | null) =>
    post<User>("/auth/register", { name, email, password, ref: ref || undefined }),
  logout: () => post<void>("/auth/logout"),
  // account
  updateAccount: (b: Partial<{ name: string; target_band: number; exam_date: string | null; clear_exam_date: boolean;
    bio: string; avatar: string; discoverable: boolean; show_band: boolean }>) =>
    patch<User>("/account", b),
  changePassword: (current_password: string, new_password: string) => post<void>("/account/password", { current_password, new_password }),
  deleteAccount: (password: string) => post<void>("/account/delete", { password }),
  // content
  topics: () => get<Cluster[]>("/topics"),
  questions: (q: Query, s?: AbortSignal) => get<{ items: QuestionOut[]; total: number }>("/questions", q, s),
  randomQuestion: (q: Query) => get<QuestionOut>("/questions/random", q),
  question: (id: number) => get<QuestionDetail>(`/questions/${id}`),
  // practice
  submitAnswer: (b: { question_id: number; text: string; session_id?: number | null; group_id?: number | null; story_id?: number | null; feedback_language: string; retry_of?: number | null }) =>
    post<AnswerOut>("/practice/answers", b),
  answer: (id: number) => get<AnswerOut>(`/answers/${id}`),
  modelAnswer: (id: number, band: number, feedback_language: string) =>
    post<AnswerOut>(`/answers/${id}/model-answer`, { band, feedback_language }),
  saveHighlights: (id: number, highlights: Highlight[]) => put<Highlight[]>(`/answers/${id}/highlights`, { highlights }),
  highlights: () => get<HighlightedAnswer[]>("/practice/highlights"),
  modelAnswers: () => get<HighlightedAnswer[]>("/practice/model-answers"),
  reviews: (limit = 9) => get<ReviewsOut>("/reviews", { limit }),
  myReview: () => get<PublicReview | null>("/reviews/mine"),
  saveReview: (b: { rating: number; text: string; context: string }) => put<PublicReview>("/reviews/mine", b),
  deleteReview: () => del("/reviews/mine"),
  notifications: () => get<{ items: AppNotification[]; unread: number }>("/notifications"),
  unreadNotifications: () => get<{ unread: number }>("/notifications/unread"),
  readNotifications: (ids?: number[]) => post<void>("/notifications/read", { ids: ids ?? null }),
  sendNews: (b: { title: string; body: string; link: string }) => post<{ sent: number }>("/studio/news", b),
  student: (uid: number) => get<StudentProfile>(`/studio/members/${uid}/profile`),
  studentWork: (uid: number, kind: string, id: number) => get<StudentWork>(`/studio/members/${uid}/work/${kind}/${id}`),
  addNote: (uid: number, b: { kind: TeacherNote["kind"]; item_id?: number; text: string; band?: number | null }) => post<TeacherNote>(`/studio/members/${uid}/notes`, b),
  marking: () => get<Record<"speaking" | "writing", MarkingCheck>>("/studio/marking"),
  rateFeedback: (id: number, helpful: boolean | null) => put<void>(`/answers/${id}/helpful`, { helpful }),
  rateWriting: (id: number, helpful: boolean | null) => put<void>(`/writing/answers/${id}/helpful`, { helpful }),
  deleteNote: (id: number) => del(`/studio/notes/${id}`),
  sticky: (page?: string) => get<StickyNote[]>("/notes", { page }),
  addSticky: (b: Pick<StickyNote, "page" | "title" | "quote" | "nth" | "text" | "color">) => post<StickyNote>("/notes", b),
  editSticky: (id: number, b: Pick<StickyNote, "text" | "color">) => put<StickyNote>(`/notes/${id}`, b),
  deleteSticky: (id: number) => del(`/notes/${id}`),
  teacherNotes: () => get<TeacherNote[]>("/teacher-notes"),
  siteStats: () => get<SiteStats>("/studio/stats"),
  errorFixed: (id: number) => post<void>(`/studio/errors/${id}/fixed`),
  studioMembers: (q: string) => get<StudioMember[]>(`/studio/members?q=${encodeURIComponent(q)}`),
  setMember: (id: number, days: number | null) => request<StudioMember>("PATCH", `/studio/members/${id}`, { days }),
  studioReviews: () => get<PublicReview[]>("/studio/reviews"),
  moderateReview: (id: number, hidden: boolean) => request<PublicReview>("PATCH", `/studio/reviews/${id}`, { hidden }),
  sessions: (q: Query) => get<{ items: SessionSummary[]; total: number }>("/sessions", q),
  session: (id: number) => get<SessionDetail>(`/sessions/${id}`),
  deleteSession: (id: number) => del(`/sessions/${id}`),
  dashboard: () => get<Dashboard>("/dashboard"),
  insights: () => get<Insights>("/insights"),
  coach: () => get<CoachState>("/insights/coach"),
  makeCoach: (feedback_language: string) => post<CoachState>("/insights/coach", { feedback_language }),
  drillDone: () => post<void>("/insights/drill/done"),
  shadowDone: () => post<void>("/insights/shadow/done"),
  drill: (category?: string) => get<{ category: string | null; items: DrillItem[] }>("/insights/drill", category ? { category } : undefined),
  // groups
  groups: () => get<Group[]>("/groups"),
  createGroup: (b: { name: string; topic_ids: number[]; question_ids: number[] }) => post<Group>("/groups", b),
  updateGroup: (id: number, b: { name: string; topic_ids: number[]; question_ids: number[] }) => put<Group>(`/groups/${id}`, b),
  deleteGroup: (id: number) => del(`/groups/${id}`),
  // stories
  stories: () => get<Story[]>("/stories"),
  story: (id: number) => get<StoryDetail>(`/stories/${id}`),
  createStory: (b: { title: string; body: string; topic_ids: number[] }) => post<Story>("/stories", b),
  updateStory: (id: number, b: { title: string; body: string; topic_ids: number[] }) => put<Story>(`/stories/${id}`, b),
  deleteStory: (id: number) => del(`/stories/${id}`),
  memorable: (b: { question_id: number; story_id?: number | null; answer_id?: number | null; level: MemorableLevel; band?: number; feedback_language: string }) =>
    post<MemorableResult>("/stories/memorable", b),
  polishStory: (id: number, level: MemorableLevel, feedback_language: string) =>
    post<StoryPolishResult>(`/stories/${id}/polish`, { level, feedback_language }),
  adaptStory: (id: number, question_id: number, feedback_language: string) =>
    post<AdaptResult>(`/stories/${id}/adapt`, { question_id, feedback_language }),
  // vocabulary
  vocabulary: (q: Query, s?: AbortSignal) => get<VocabPage>("/vocabulary", q, s),
  addVocab: (b: Partial<VocabItem> & { term: string }) => post<VocabItem>("/vocabulary", b),
  deleteVocab: (id: number) => del(`/vocabulary/${id}`),
  fillVocabLevels: () => post<{ items: { id: number; level: CefrLevel }[] }>("/vocabulary/levels", {}),
  decks: () => get<Deck[]>("/vocabulary/decks"),
  createDeck: (b: { name: string; item_ids: number[] }) => post<Deck>("/vocabulary/decks", b),
  deleteDeck: (id: number) => del(`/vocabulary/decks/${id}`),
  reviewVocab: (b: { deck_id?: number; results: { id: number; known: boolean }[] }) =>
    post<{ items: { id: number; mastery: number }[] }>("/vocabulary/review", b),
  generateVocab: (b: { topic: string; count: number; level?: CefrLevel | null; save: boolean; feedback_language: string }) =>
    post<GenerateResult>("/vocabulary/generate", b),
  // v2: voice answers, dictionary, library, plans, missions, community
  submitVoiceAnswer: (f: FormData) => form<AnswerOut>("/practice/voice-answers", f),
  writingPrompts: () => get<{ items: WritingPrompt[] }>("/writing/prompts"),
  evaluateWriting: (body: { prompt_id: string; text: string; mode: "practice" | "exam"; seconds: number; feedback_language: string; retry_of?: number | null }) =>
    post<WritingAnswer>("/writing/evaluate", body),
  writingAnswers: () => get<{ items: WritingAnswer[] }>("/writing/answers"),
  writingAnswer: (id: number) => get<WritingAnswer>(`/writing/answers/${id}`),
  saveWritingHighlights: (id: number, highlights: Highlight[]) => put<Highlight[]>(`/writing/answers/${id}/highlights`, { highlights }),
  writingHighlights: () => get<WritingHighlighted[]>("/writing/highlights"),
  simPapers: () => get<{ premium: boolean; items: SimPaper[] }>("/simulator/papers"),
  simPaper: (id: string) => get<SimPaper & { premium: boolean }>(`/simulator/papers/${id}`),
  simTest: (slug: string) => get<SimTest>(`/simulator/tests/${slug}`),
  simCheck: (slug: string, answers: Record<string, string>) => post<{ items: SimMark[] }>(`/simulator/tests/${slug}/check`, { answers, mode: "practice" }),
  simSubmit: (slug: string, answers: Record<string, string>, mode: "practice" | "exam") =>
    post<SimResult>(`/simulator/tests/${slug}/submit`, { answers, mode }),
  mockTests: () => get<MockSummary[]>("/mock-tests"),
  mockTest: (id: number) => get<MockDetail>(`/mock-tests/${id}`),
  deleteMock: (id: number) => del(`/mock-tests/${id}`),
  mockSlots: () => get<MockBookings>("/mock-slots"),
  bookMockSlot: (id: number) => post<MockSlot>(`/mock-slots/${id}/book`),
  releaseMockSlot: (id: number) => del(`/mock-slots/${id}/book`),
  payMockSlot: (id: number) => post<{ redirect_url: string }>(`/mock-slots/${id}/pay`),
  mockEvaluationUrl: (id: number) => `/api/mock-slots/${id}/evaluation`,
  studioMockSlots: () => get<StudioMockSlot[]>("/studio/mock-slots"),
  openMockSlot: (starts_at: string) => post<StudioMockSlot>("/studio/mock-slots", { starts_at }),
  cancelMockSlot: (id: number) => del(`/studio/mock-slots/${id}`),
  markMockPaid: (id: number, user_id: number) => post<StudioMockSlot>(`/studio/mock-slots/${id}/paid`, { user_id }),
  linkMockSlot: (id: number, link: string) => put<StudioMockSlot>(`/studio/mock-slots/${id}/link`, { link }),
  evaluateMock: (id: number, bands: Record<string, number>, file: File | null) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(bands)) f.append(k, String(v));
    if (file) f.append("file", file);
    return form<StudioMockSlot>(`/studio/mock-slots/${id}/evaluation`, f);
  },
  draftMockNotes: (id: number) => post<{ text: string }>(`/studio/mock-slots/${id}/notes`),
  saveMockNotes: (id: number, text: string) => put<StudioMockSlot>(`/studio/mock-slots/${id}/notes`, { text }),
  lookup: (word: string, ai = true) => get<DictResult>(`/dictionary/${encodeURIComponent(word)}`, ai ? undefined : { ai: "false" }),
  enrichWord: (word: string) => post<Pick<DictResult, "word" | "enrichment" | "enrichment_status">>(`/dictionary/${encodeURIComponent(word)}/enrich`, {}),
  suggest: (q: string, s?: AbortSignal, remote = true) => get<{ q: string; items: Suggestion[] }>("/dictionary/suggest", remote ? { q } : { q, remote: "false" }, s),
  listen: (q: Query, s?: AbortSignal) => get<{ items: ContentSummary[] }>("/listen", q, s),
  listenItem: (slug: string) => get<ContentDetail>(`/listen/${slug}`),
  completeListen: (slug: string) => post<void>(`/listen/${slug}/complete`),
  billing: () => get<Billing>("/billing"),
  checkout: (months: number, code?: string) => post<Checkout>("/billing/checkout", { months, code: code || undefined }),
  pay: (months: number, code?: string) => post<{ redirect_url: string }>("/billing/pay", { months, code: code || undefined }),
  missions: () => get<MissionsOverview>("/missions"),
  claimMission: (key: string) => post<{ points: number; balance: number }>(`/missions/${key}/claim`),
  vocabQuiz: () => get<VocabQuizOverview>("/games/vocab-quiz"),
  levelTest: () => get<{ questions: LevelQuestion[] }>("/level-test"),
  gradeLevelTest: (answers: Record<string, string>) => post<LevelResult>("/level-test/grade", { answers }),
  onboarding: (data: OnboardingIn) => post<User>("/account/onboarding", data),
  startVocabQuiz: () => post<QuizStart>("/games/vocab-quiz/start"),
  answerVocabQuiz: (index: number, choice: string) => post<QuizAnswerResult>("/games/vocab-quiz/answer", { index, choice }),
  claimReferral: (ref: string) => post<{ points: number; balance: number }>("/referrals/claim", { ref }),
  redeem: (percent: number) => post<{ code: string; percent: number; expires_at: string; balance: number }>("/rewards/redeem", { percent }),
  redeemCredits: (credits: number) => post<{ ai_credits: number; balance: number }>("/rewards/credits", { credits }),
  clubs: () => get<Club[]>("/clubs"),
  club: (id: number) => get<ClubDetail>(`/clubs/${id}`),
  createClub: (b: { name: string; description: string; focus: string; band_min: number; band_max: number }) => post<Club>("/clubs", b),
  joinClub: (id: number) => post<void>(`/clubs/${id}/join`),
  leaveClub: (id: number) => post<void>(`/clubs/${id}/leave`),
  deleteClub: (id: number) => del(`/clubs/${id}`),
  posts: (clubId: number, before?: number) => get<{ items: ClubPost[]; has_more: boolean }>(`/clubs/${clubId}/posts`, { before }),
  createPost: (clubId: number, body: string, shared_answer_id?: number | null, parent_id?: number | null) =>
    post<ClubPost>(`/clubs/${clubId}/posts`, { body, shared_answer_id, parent_id }),
  reactToPost: (id: number, value: -1 | 0 | 1) => put<Reactions>(`/posts/${id}/reaction`, { value }),
  deletePost: (id: number) => del(`/posts/${id}`),
  myAnswers: () => get<{ id: number; question: string; part: number; band: number; created_at: string }[]>("/community/my-answers"),
  rooms: () => get<RoomSummary[]>("/rooms"),
  room: (id: number) => get<RoomDetail>(`/rooms/${id}`),
  createRoom: (b: { title: string; club_id?: number | null; question_id?: number | null; scheduled_at?: string | null; invite_user_ids: number[] }) =>
    post<RoomSummary>("/rooms", b),
  joinRoom: (id: number) => post<void>(`/rooms/${id}/join`),
  leaveRoom: (id: number) => post<void>(`/rooms/${id}/leave`),
  closeRoom: (id: number) => post<void>(`/rooms/${id}/close`),
  messages: (id: number, after?: number) => get<RoomMessage[]>(`/rooms/${id}/messages`, { after }),
  sendMessage: (id: number, body: string) => post<RoomMessage>(`/rooms/${id}/messages`, { body }),
  sendVoice: (id: number, f: FormData) => form<RoomMessage>(`/rooms/${id}/voice`, f),
  suggestions: () => get<{ needs_opt_in: boolean; items: PublicUser[] }>("/partners/suggestions"),
  partners: () => get<PartnersOut>("/partners"),
  requestPartner: (to_user_id: number, message: string) => post<{ request_id: number }>("/partners/requests", { to_user_id, message }),
  respondPartner: (id: number, action: "accept" | "decline" | "withdraw") => post<void>(`/partners/requests/${id}/${action}`),
  removePartner: (userId: number) => del(`/partners/${userId}`),
  block: (user_id: number) => post<void>("/blocks", { user_id }),
  unblock: (userId: number) => del(`/blocks/${userId}`),
  blocks: () => get<PublicUser[]>("/blocks"),
  report: (target_type: "user" | "post" | "message" | "club", target_id: number, reason: string) =>
    post<void>("/reports", { target_type, target_id, reason }),
  // v3: content studio (admins)
  studio: {
    overview: () => get<StudioOverview>("/studio/overview"),
    questions: (q: Query) => get<{ items: StudioQuestion[]; total: number }>("/studio/questions", q),
    saveQuestion: (b: { part: number; text: string; cue_points: string[]; topics: string[]; source: string; is_active: boolean }, id?: number) =>
      id ? put<StudioQuestion>(`/studio/questions/${id}`, b) : post<StudioQuestion>("/studio/questions", b),
    deleteQuestion: (id: number) => request<{ result: string }>("DELETE", `/studio/questions/${id}`),
    words: (q: Query) => get<{ items: CuratedWord[]; total: number }>("/studio/words", q),
    saveWord: (b: Partial<CuratedWord>, id?: number) => (id ? put<CuratedWord>(`/studio/words/${id}`, b) : post<CuratedWord>("/studio/words", b)),
    deleteWord: (id: number) => del(`/studio/words/${id}`),
    content: () => get<StudioContent[]>("/studio/content"),
    saveContent: (b: Record<string, unknown>, id?: number) => (id ? put<StudioContent>(`/studio/content/${id}`, b) : post<StudioContent>("/studio/content", b)),
    deleteContent: (id: number) => del(`/studio/content/${id}`),
    docs: () => get<StudioDoc[]>("/studio/docs"),
    doc: (id: number) => get<StudioDoc>(`/studio/docs/${id}`),
    saveDoc: (b: Record<string, unknown>, id?: number) => (id ? put<StudioDoc>(`/studio/docs/${id}`, b) : post<StudioDoc>("/studio/docs", b)),
    deleteDoc: (id: number) => del(`/studio/docs/${id}`),
    searchDocs: (q: string, part?: number) => get<RagHit[]>("/studio/docs-search", { q, part }),
    import: (kind: "questions" | "words" | "content", b: { format: "csv" | "json"; data: string; source: string; dry_run: boolean; rights_confirmed: boolean }) =>
      post<ImportResult>(`/studio/${kind}/import`, b),
  },
};
