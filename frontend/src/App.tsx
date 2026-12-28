import { lazy, Suspense, useEffect, useRef, type ReactNode } from "react";
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { CrashGuard } from "./components/CrashGuard";
import { Loader } from "./components/Loader";
import { ErrorState, PageSkeleton, ToastProvider, useAct } from "./components/ui";
import { AuthProvider, useAuth } from "./lib/auth";
import { POSTS } from "./lib/blog";
import { useI18n } from "./lib/i18n";
import { pageOpened } from "./lib/monitor";
import { PrefsProvider } from "./lib/prefs";
import { Landing } from "./pages/Landing";

// The authenticated app is code-split so the landing page stays light.
const AuthPage = lazy(() => import("./pages/Auth"));
const Recovery = lazy(() => import("./pages/Recovery"));
const Privacy = lazy(() => import("./pages/Privacy"));
const About = lazy(() => import("./pages/About"));
const HowItWorks = lazy(() => import("./pages/HowItWorks"));
const Centers = lazy(() => import("./pages/Centers"));
const Blog = lazy(() => import("./pages/Blog"));
const LevelTest = lazy(() => import("./pages/LevelTest"));
const NotFound = lazy(() => import("./pages/NotFound"));
const AppLayout = lazy(() => import("./app/AppLayout"));
const Dashboard = lazy(() => import("./app/Dashboard"));
const MockTest = lazy(() => import("./app/MockTest"));
const Drill = lazy(() => import("./app/Drill"));
const Shadow = lazy(() => import("./app/Shadow"));
const Practice = lazy(() => import("./app/Practice"));
const Library = lazy(() => import("./app/Library"));
const Stories = lazy(() => import("./app/Stories"));
const StoryDetail = lazy(() => import("./app/StoryDetail"));
const Vocabulary = lazy(() => import("./app/Vocabulary"));
const Insights = lazy(() => import("./app/Insights"));
const History = lazy(() => import("./app/History"));
const Notes = lazy(() => import("./app/Notes"));
const Highlights = lazy(() => import("./app/Highlights"));
const SessionDetail = lazy(() => import("./app/SessionDetail"));
const Account = lazy(() => import("./app/Account"));
const ListenItem = lazy(() => import("./app/Listen"));
const Plans = lazy(() => import("./app/Plans"));
const Missions = lazy(() => import("./app/Missions"));
const VocabQuiz = lazy(() => import("./app/VocabQuiz"));
const Notifications = lazy(() => import("./app/Notifications"));
const Clubs = lazy(() => import("./app/Clubs"));
const ClubDetail = lazy(() => import("./app/ClubDetail"));
const Room = lazy(() => import("./app/Room"));
const Studio = lazy(() => import("./app/Studio"));
const Student = lazy(() => import("./app/Student"));
const Writing = lazy(() => import("./app/Writing"));
const Simulator = lazy(() => import("./app/Simulator"));
const Exam = lazy(() => import("./app/Exam"));
const SimPaper = lazy(() => import("./app/SimPaper"));

/** Search-result text of the public pages; the rest keep the one in index.html. */
const DESCRIPTIONS: Record<string, string> = {
  "/about": "اسموتی را یک معلم آیلتس ساخته تا بدون یک هفته انتظار بفهمی پاسخ اسپیکینگ و رایتینگت چقدر خوب است و کجایش ایراد دارد.",
  "/how-it-works": "ببین تمرین آیلتس در اسموتی چطور پیش می‌رود: مهارت را انتخاب کن، جواب بده، نمره هر معیار و اصلاح جمله‌هایت را بگیر و همان اشتباه‌ها را تمرین کن.",
  "/ielts-centers": "مراکز آیلتس در تهران، زنجان، اصفهان، مشهد و شیراز روی نقشه ایران: نشانی، تلفن، ساعت کاری و وضعیت برگزاری آزمون.",
  "/blog": "نکته‌های کوتاه آیلتس از یک معلم: نمره اسپیکینگ، زمان‌بندی رایتینگ و اشتباه‌های رایج لیسنینگ.",
  "/level-test": "تعیین سطح رایگان انگلیسی با ۲۰ سؤال: سطحت را در مقیاس CEFR و نمره تقریبی آیلتست را همان لحظه ببین.",
  "/privacy": "اسموتی چه اطلاعاتی از تو نگه می‌دارد، برای چه کاری و چطور می‌توانی آن‌ها را ببینی یا پاک کنی.",
};
for (const p of POSTS) DESCRIPTIONS[`/blog/${p.slug}`] = p.excerpt.fa;
const SITE_DESCRIPTION = document.querySelector('meta[name="description"]')?.getAttribute("content") ?? "";

/** Canonical link and description of the page shown: index.html's fixed ones told search engines every page was the home page. */
function Canonical() {
  const { pathname } = useLocation();
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (link) link.href = new URL(pathname, link.href).href;
    document.querySelector('meta[name="description"]')?.setAttribute("content", DESCRIPTIONS[pathname] ?? SITE_DESCRIPTION);
  }, [pathname]);
  return null;
}

/** Counts the page for the Studio's visitor numbers, leaving out admins so your own visits don't inflate them. */
function Visits() {
  const { pathname } = useLocation();
  const { user, status } = useAuth();
  const skip = status !== "ready" || !!user?.is_admin;
  useEffect(() => { if (!skip) pageOpened(pathname); }, [pathname, skip]);
  return null;
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, status, error, retry } = useAuth();
  const loc = useLocation();
  if (status === "loading") return <div className="boot"><Loader /></div>;
  if (!user && status === "failed") return <div className="boot"><ErrorState error={error} onRetry={retry} /></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />;
  return <>{children}</>;
}

/** Login, sign-up and password pages. Someone already signed in sees who they are and can switch account,
 *  instead of being bounced to the dashboard with no way to use another email. */
function GuestOnly({ children }: { children: ReactNode }) {
  const { user, status, logout } = useAuth();
  const act = useAct();
  const { t } = useI18n();
  const loc = useLocation();
  // was someone already signed in when this page opened? Only then show the card; signing in here goes straight on.
  const wasSignedIn = useRef<boolean | null>(null);
  if (status === "loading") return <div className="boot"><Loader /></div>;
  if (!user) wasSignedIn.current = false;   // after signing out here, the next sign-in goes straight on too
  wasSignedIn.current ??= !!user;
  if (user && !wasSignedIn.current) {
    const from = (loc.state as { from?: string } | null)?.from;
    return <Navigate to={from?.startsWith("/app") ? from : "/app"} replace />;
  }
  if (user) return (
    <div className="signed-in-gate">
      <div className="signed-in-card" role="status">
        <h1>{t("auth.signedIn.title")}</h1>
        <p className="muted">{t("auth.signedIn.as", { name: user.name, email: user.email })}</p>
        <Link className="btn btn-primary btn-block" to="/app">{t("auth.signedIn.continue")}</Link>
        <button type="button" className="btn btn-secondary btn-block" onClick={() => act(logout)}>{t("auth.signedIn.switch")}</button>
      </div>
    </div>
  );
  return <>{children}</>;
}

export function App() {
  return (
    <PrefsProvider>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <Canonical />
            <Visits />
            <CrashGuard><Suspense fallback={<div className="boot"><Loader /></div>}>
              <Routes>
                <Route path="/" element={<Landing />} />
                <Route path="/login" element={<GuestOnly><AuthPage mode="login" /></GuestOnly>} />
                <Route path="/register" element={<GuestOnly><AuthPage mode="register" /></GuestOnly>} />
                <Route path="/forgot-password" element={<GuestOnly><Recovery mode="forgot" /></GuestOnly>} />
                <Route path="/reset-password" element={<Recovery mode="reset" />} />
                <Route path="/privacy" element={<Privacy />} />
                <Route path="/about" element={<About />} />
                <Route path="/how-it-works" element={<HowItWorks />} />
                <Route path="/ielts-centers" element={<Centers />} />
                <Route path="/blog" element={<Blog />} />
                <Route path="/blog/:slug" element={<Blog />} />
                <Route path="/level-test" element={<LevelTest />} />
                <Route path="/app" element={<RequireAuth><AppLayout /></RequireAuth>}>
                  <Route index element={<Suspense fallback={<PageSkeleton />}><Dashboard /></Suspense>} />
                  <Route path="practice" element={<Suspense fallback={<PageSkeleton />}><Practice /></Suspense>} />
                  <Route path="mock" element={<Suspense fallback={<PageSkeleton />}><MockTest /></Suspense>} />
                  <Route path="mock/:id" element={<Suspense fallback={<PageSkeleton />}><MockTest /></Suspense>} />
                  <Route path="shadow" element={<Suspense fallback={<PageSkeleton />}><Shadow /></Suspense>} />
                  <Route path="drill" element={<Suspense fallback={<PageSkeleton />}><Drill /></Suspense>} />
                  <Route path="library" element={<Suspense fallback={<PageSkeleton />}><Library /></Suspense>} />
                  <Route path="stories" element={<Suspense fallback={<PageSkeleton />}><Stories /></Suspense>} />
                  <Route path="stories/:id" element={<Suspense fallback={<PageSkeleton />}><StoryDetail /></Suspense>} />
                  <Route path="vocabulary" element={<Suspense fallback={<PageSkeleton />}><Vocabulary /></Suspense>} />
                  <Route path="insights" element={<Suspense fallback={<PageSkeleton />}><Insights /></Suspense>} />
                  <Route path="history" element={<Suspense fallback={<PageSkeleton />}><History /></Suspense>} />
                  <Route path="notes" element={<Suspense fallback={<PageSkeleton />}><Notes /></Suspense>} />
                  <Route path="highlights" element={<Suspense fallback={<PageSkeleton />}><Highlights /></Suspense>} />
                  <Route path="history/:id" element={<Suspense fallback={<PageSkeleton />}><SessionDetail /></Suspense>} />
                  <Route path="account" element={<Suspense fallback={<PageSkeleton />}><Account /></Suspense>} />
                  <Route path="listen/:slug" element={<Suspense fallback={<PageSkeleton />}><ListenItem /></Suspense>} />
                  <Route path="plans" element={<Suspense fallback={<PageSkeleton />}><Plans /></Suspense>} />
                  <Route path="missions" element={<Suspense fallback={<PageSkeleton />}><Missions /></Suspense>} />
                  <Route path="missions/vocab-quiz" element={<Suspense fallback={<PageSkeleton />}><VocabQuiz /></Suspense>} />
                  <Route path="notifications" element={<Suspense fallback={<PageSkeleton />}><Notifications /></Suspense>} />
                  <Route path="clubs" element={<Suspense fallback={<PageSkeleton />}><Clubs /></Suspense>} />
                  <Route path="clubs/:id" element={<Suspense fallback={<PageSkeleton />}><ClubDetail /></Suspense>} />
                  <Route path="sessions/:id" element={<Suspense fallback={<PageSkeleton />}><Room /></Suspense>} />
                  <Route path="studio" element={<Suspense fallback={<PageSkeleton />}><Studio /></Suspense>} />
                  <Route path="studio/student/:uid" element={<Suspense fallback={<PageSkeleton />}><Student /></Suspense>} />
                  <Route path="studio/student/:uid/:kind/:id" element={<Suspense fallback={<PageSkeleton />}><Student /></Suspense>} />
                  <Route path="writing" element={<Suspense fallback={<PageSkeleton />}><Writing /></Suspense>} />
                  <Route path="writing/answers/:answerId" element={<Suspense fallback={<PageSkeleton />}><Writing /></Suspense>} />
                  <Route path="writing/:promptId" element={<Suspense fallback={<PageSkeleton />}><Writing /></Suspense>} />
                  <Route path="simulator" element={<Suspense fallback={<PageSkeleton />}><Simulator /></Suspense>} />
                  <Route path="simulator/:paperId" element={<Suspense fallback={<PageSkeleton />}><SimPaper /></Suspense>} />
                </Route>
                <Route path="/exam/:slug" element={<RequireAuth><Suspense fallback={<PageSkeleton />}><Exam /></Suspense></RequireAuth>} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense></CrashGuard>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </PrefsProvider>
  );
}
