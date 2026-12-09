// Smoothie load test (k6). Simulates learners browsing, posting and reacting in clubs, and chatting in rooms.
//
// Run it ONLY against a local copy started with loadtest/run-local.ps1 (fake AI off, rate limits raised,
// its own throwaway database). Never point it at the live Hugging Face Space.
//
//   k6 run loadtest/k6-smoothie.js                       # default ramp: 10 -> 50 -> 100 users
//   k6 run -e PEAK=200 loadtest/k6-smoothie.js           # push harder
//   k6 run -e PEAK=10 -e SCALE=0.2 loadtest/k6-smoothie.js   # 1-minute dry run
//   k6 run -e BASE=http://localhost:8020 loadtest/k6-smoothie.js
//
// AI routes (speaking/writing marking) are left out on purpose: they wait on Gemini, so they measure Google,
// not this server, and they would burn the daily quota.
import http from "k6/http";
import ws from "k6/ws";
import { check, group, sleep } from "k6";
import { Counter, Trend } from "k6/metrics";

const BASE = __ENV.BASE || "http://localhost:8020";
const PEAK = Number(__ENV.PEAK || 100);
const SCALE = Number(__ENV.SCALE || 1);                   // 0.2 = a 1-minute dry run
const sec = (n) => `${Math.max(5, Math.round(n * SCALE))}s`;
const RUN = __ENV.RUN || String(Date.now()).slice(-6);   // keeps test accounts unique per run
const PASSWORD = "local-only-Test-123";

const rateLimited = new Counter("rate_limited");          // 429s: the app protecting itself, not a crash
const wsMessages = new Counter("ws_messages_received");
const pageTime = new Trend("page_load_ms", true);          // all calls one screen makes, end to end

// 429 is an expected answer (limits are per user); everything else 4xx/5xx is a failure.
http.setResponseCallback(http.expectedStatuses({ min: 200, max: 399 }, 429));

export const options = {
  noCookiesReset: true,                    // stay signed in across iterations, like a real browser
  scenarios: {
    browsing: {
      executor: "ramping-vus", exec: "browse", startVUs: 0,
      stages: [
        { duration: sec(30), target: Math.round(PEAK * 0.1) },
        { duration: sec(60), target: Math.round(PEAK * 0.5) },
        { duration: sec(120), target: PEAK },
        { duration: sec(60), target: PEAK },
        { duration: sec(30), target: 0 },
      ],
    },
    chatting: {
      executor: "constant-vus", exec: "chat", vus: Math.max(2, Math.round(PEAK * 0.1)), duration: sec(240), startTime: sec(30),
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],          // fewer than 1% real errors
    http_req_duration: ["p(95)<800"],        // 95% of requests under 0.8 s
    page_load_ms: ["p(95)<2000"],            // a whole screen under 2 s for 95% of loads
    checks: ["rate>0.98"],
  },
};

const json = { headers: { "Content-Type": "application/json" } };

function note(res) {
  if (res.status === 429) rateLimited.add(1);
  return res;
}

// Each virtual user signs up once (or logs in if the account already exists) and keeps its cookie.
function ensureUser(kind) {
  if (__ITER > 0) return;
  const email = `load-${kind}-${__VU}-${RUN}@example.com`;
  let r = note(http.post(`${BASE}/api/auth/register`, JSON.stringify({ email, password: PASSWORD, name: `Load ${kind} ${__VU}` }), json));
  if (r.status !== 201) r = note(http.post(`${BASE}/api/auth/login`, JSON.stringify({ email, password: PASSWORD }), json));
  check(r, { "signed in": (x) => x.status === 200 || x.status === 201 });
}

function screen(name, paths) {
  const t0 = Date.now();
  const res = http.batch(paths.map((p) => ["GET", `${BASE}/api${p}`]));
  res.forEach(note);
  pageTime.add(Date.now() - t0, { screen: name });
  check(res, { [`${name} loads`]: (rs) => rs.every((x) => x.status === 200 || x.status === 429) });
  return res;
}

let clubId = null;

export function browse() {
  ensureUser("b");
  group("dashboard", () => screen("dashboard", ["/auth/me", "/dashboard", "/notifications/unread", "/missions"]));
  sleep(1 + Math.random() * 2);

  group("clubs", () => {
    const [list] = screen("clubs", ["/clubs", "/rooms", "/partners"]);
    if (clubId === null && list.status === 200) {
      const clubs = list.json();
      clubId = clubs.length ? clubs[0].id : 0;
      if (clubId) note(http.post(`${BASE}/api/clubs/${clubId}/join`));
    }
    if (!clubId) return;
    const [, posts] = screen("club", [`/clubs/${clubId}`, `/clubs/${clubId}/posts`]);
    if (posts.status !== 200) return;
    const items = posts.json().items || [];
    // react to someone else's post now and then, reply less often, post rarely (posting is limited to 10 per 10 min)
    const others = items.filter((p) => !p.mine);
    if (others.length && Math.random() < 0.5) {
      const p = others[Math.floor(Math.random() * others.length)];
      const r = note(http.put(`${BASE}/api/posts/${p.id}/reaction`, JSON.stringify({ value: Math.random() < 0.8 ? 1 : -1 }), json));
      check(r, { "reaction saved": (x) => x.status === 200 || x.status === 429 });
      if (Math.random() < 0.2) {
        const rr = note(http.post(`${BASE}/api/clubs/${clubId}/posts`, JSON.stringify({ body: `Good point (${__VU}-${__ITER})`, parent_id: p.id }), json));
        check(rr, { "reply posted": (x) => x.status === 201 || x.status === 429 });
      }
    }
    if (Math.random() < 0.1) {
      const r = note(http.post(`${BASE}/api/clubs/${clubId}/posts`, JSON.stringify({ body: `Load test post ${__VU}-${__ITER}` }), json));
      check(r, { "post created": (x) => x.status === 201 || x.status === 429 });
    }
  });
  sleep(1 + Math.random() * 2);

  group("library", () => screen("stories", ["/listen", "/stories", "/vocabulary"]));
  sleep(1 + Math.random() * 2);
  group("exams", () => screen("simulator", ["/simulator/papers", "/mock-tests", "/writing/prompts"]));
  sleep(2 + Math.random() * 3);
}

let roomId = null;

export function chat() {
  ensureUser("c");
  if (roomId === null) {
    // a room needs a club (or an invited partner): join the first club and open the room there
    const clubs = note(http.get(`${BASE}/api/clubs`));
    const club = clubs.status === 200 && clubs.json().length ? clubs.json()[0].id : null;
    if (club) note(http.post(`${BASE}/api/clubs/${club}/join`));
    const r = note(http.post(`${BASE}/api/rooms`, JSON.stringify({ title: `Load room ${__VU}`, club_id: club, invite_user_ids: [] }), json));
    check(r, { "room created": (x) => x.status === 201 || x.status === 200 });
    roomId = r.status < 300 ? r.json().id : 0;
  }
  if (!roomId) { sleep(5); return; }
  const cookie = Object.entries(http.cookieJar().cookiesForURL(BASE)).map(([k, v]) => `${k}=${v[0]}`).join("; ");
  const res = ws.connect(`${BASE.replace(/^http/, "ws")}/api/ws/rooms/${roomId}`, { headers: { Cookie: cookie, Origin: BASE } }, (socket) => {
    socket.on("message", () => wsMessages.add(1));
    socket.on("open", () => {
      // talk over REST like the real page does; the socket only listens
      for (let i = 0; i < 5; i++) {
        socket.setTimeout(() => {
          note(http.post(`${BASE}/api/rooms/${roomId}/messages`, JSON.stringify({ body: `hello ${i} from ${__VU}` }), json));
        }, 1000 + i * 2500);
      }
      socket.setTimeout(() => socket.close(), 15000);
    });
  });
  check(res, { "socket connected": (r) => r && r.status === 101 });
  sleep(2);
}
