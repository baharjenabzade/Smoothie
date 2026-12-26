"""Demo learners for trying every page on your own computer. Run from backend/:

  python -m app.seed.demo            # add them (running it again starts them fresh)
  python -m app.seed.demo --remove   # delete them and everything they made

Sign in with any address below and PASSWORD. It works through the site's own API with prepared feedback, so nothing
is sent to the AI and no email goes out. It refuses to run anywhere but on a local SQLite database.
"""
import io
import json
import os
import sys
import wave
import zipfile
from datetime import date, datetime, timedelta, timezone
from xml.sax.saxutils import escape

os.environ["MAIL_RELAY_URL"] = ""
os.environ["LLM_PROVIDER"] = "none"

from sqlalchemy import delete, select, update

from app.ai import schemas as s
from app.core.config import get_settings
from app.db import SessionLocal
from app.models import (
    Answer, Club, ClubPost, ContentProgress, GrammarIssue, MockSlot, MockTest, Notification, Payment, PointsEvent,
    PracticeSession, Question, RoomMessage, SimAttempt, TeacherNote, UsageEvent, User, VocabQuizAttempt, VocabularyItem,
    WritingAnswer,
)
from app.services.metrics import speaking_metrics
from app.services.mock import DOCX

PASSWORD = "smoothie-demo-1"
STUDENT = "demo.student@example.com"  # Premium, two months of history in every feature
NEW = "demo.new@example.com"          # empty account: first-visit questions and empty pages
TEACHER = "demo.teacher@example.com"  # admin: Content studio, student profiles, comments
FRIENDS = {  # email: (name, about, target band)
    "demo.sara@example.com": ("Sara Ahmadi", "هر شب نیم ساعت اسپیکینگ تمرین می‌کنم.", 7.5),
    "demo.reza@example.com": ("Reza Karimi", "Software developer. Exam in March.", 7.0),
    "demo.niloofar@example.com": ("Niloofar Moradi", "دنبال هم‌تمرین برای پارت ۲ هستم.", 7.0),
    "demo.amir@example.com": ("Amir Hosseini", "Nurse, preparing for General Training.", 6.5),
    "demo.maryam@example.com": ("Maryam Jafari", "عاشق پادکست و داستان کوتاه.", 8.0),
}
EMAILS = [STUDENT, NEW, TEACHER, *FRIENDS]
CLUB = "Demo: Evening Speakers"

# text, mistakes (said, better, why, category), upgrades (said, level, better, level, type, meaning, example), model answer
SPEAKING = {
    "hometown": (1, "Where is your hometown?",
        "I am from Shiraz, it is a big city in the south of Iran. I live there since I was born. People is very friendly and the weather is very good in spring. Many tourist come to see the gardens.",
        [("I live there since I was born", "I have lived there since I was born", "کاری که از گذشته شروع شده و ادامه دارد، حال کامل می‌خواهد.", "verb_tense"),
         ("People is very friendly", "People are very friendly", "people جمع است و فعل جمع می‌گیرد.", "subject_verb_agreement"),
         ("Many tourist come", "Many tourists come", "بعد از many اسم جمع می‌آید.", "other")],
        [("very friendly", "A2", "warm and welcoming", "B2", "collocation", "گرم و مهمان‌نواز", "People in Shiraz are warm and welcoming.")],
        "I'm from Shiraz, a large city in the south of Iran that's famous for its gardens and poets. I've lived there all my life. People are warm and welcoming, and in spring the whole city smells of orange blossom."),
    "work": (1, "Do you work or are you a student?",
        "I am a student in university. I study architecture and this is my last year. I choose it because I like drawing and I am interested to buildings. After that I want to continue in other country.",
        [("in university", "at university", "با university حرف اضافه‌ی at می‌آید.", "prepositions"),
         ("I choose it because", "I chose it because", "انتخاب در گذشته انجام شده، پس گذشته‌ی ساده لازم است.", "verb_tense"),
         ("interested to buildings", "interested in buildings", "interested همیشه با in می‌آید.", "prepositions")],
        [("I like drawing", "A1", "I've always been keen on drawing", "B2", "expression", "همیشه علاقه داشته‌ام", "I've always been keen on drawing.")],
        "I'm in my final year of an architecture degree. I chose it because I've always been keen on drawing and I'm fascinated by how buildings shape the way people live. Next year I'm hoping to do a master's abroad."),
    "music": (1, "What kind of music do you listen to?",
        "It depends on my mood. When I study I listen calm music, for example piano. But when I am in the gym I prefer something with more energy. My brother give me many songs because he plays the guitar.",
        [("I listen calm music", "I listen to calm music", "فعل listen با to می‌آید.", "prepositions"),
         ("My brother give me", "My brother gives me", "برای سوم شخص مفرد s لازم است.", "subject_verb_agreement")],
        [("calm music", "A2", "soothing instrumental music", "C1", "collocation", "موسیقی بی‌کلام آرام‌بخش", "I put on soothing instrumental music when I revise.")],
        "It really depends on my mood. When I'm revising, I put on soothing instrumental music, mostly piano, but at the gym I need something far more upbeat. My brother plays the guitar, so he's always sending me new songs."),
    "teacher": (2, "Describe a teacher who had a positive influence on you.",
        "Um I want to talk about my English teacher in high school. Her name was Mrs Rahimi and she was, you know, very patient. She teached us with songs and short films, not only with book. Before her class I was shy and I never speak in front of people. One day she asked me to tell a story about my family and everybody listened. After that I felt more confident. I think she changed my life because now I am enjoying to speak with new people.",
        [("She teached us", "She taught us", "گذشته‌ی teach می‌شود taught.", "verb_tense"),
         ("I never speak in front of people", "I never spoke in front of people", "چون درباره‌ی گذشته حرف می‌زنی، فعل هم گذشته است.", "verb_tense"),
         ("I am enjoying to speak", "I enjoy speaking", "بعد از enjoy فعل ing‌دار می‌آید.", "word_choice")],
        [("very patient", "B1", "incredibly patient", "B2", "collocation", "بی‌نهایت صبور", "She was incredibly patient with shy students."),
         ("I felt more confident", "B1", "it gave me a real confidence boost", "C1", "expression", "اعتمادبه‌نفسم را خیلی بالا برد", "Her feedback gave me a real confidence boost.")],
        "I'd like to talk about Mrs Rahimi, who taught me English in high school. She was incredibly patient, and instead of sticking to the textbook she used songs and short films. I was painfully shy back then, until one day she asked me to tell a story about my family. Everyone listened, and it gave me a real confidence boost. Looking back, that lesson is the reason I enjoy meeting new people today."),
    "trip": (2, "Describe a trip you took that you remember well.",
        "Last summer I went to Gilan with three friends. We rented a small wooden house near the forest and we stayed there for four days. The weather was foggy in the mornings, which made everything look mysterious. On the second day we got lost while we were hiking, but a local man helped us and invited us for tea. It was the most kind thing that a stranger has done for me. I will never forget it.",
        [("It was the most kind thing", "It was the kindest thing", "صفت‌های کوتاه با est عالی می‌شوند.", "word_choice"),
         ("that a stranger has done for me", "that a stranger has ever done for me", "با صفت عالی و حال کامل، ever جمله را طبیعی می‌کند.", "verb_tense")],
        [("got lost", "A2", "lost our bearings", "C1", "idiom", "مسیر را گم کردیم", "We lost our bearings in the fog.")],
        "Last summer three friends and I rented a wooden cabin on the edge of a forest in Gilan. Every morning the fog rolled in and made everything look mysterious. On the second day we lost our bearings on a hike, but a local man found us, walked us back and insisted we stay for tea. It was the kindest thing a stranger has ever done for me."),
    "cities": (3, "How have towns and cities in your country changed in recent years?",
        "I think cities have become much more crowded, mainly because young people move there to find a job. As a result, there are many tall buildings and less green spaces. On the other hand, public transport has improved a lot, so it is easier to travel. If governments would invest more in smaller towns, people would not need to leave them.",
        [("less green spaces", "fewer green spaces", "برای اسم قابل شمارش fewer به کار می‌رود.", "word_choice"),
         ("If governments would invest", "If governments invested", "در شرطی نوع دوم، بعد از if گذشته‌ی ساده می‌آید.", "verb_tense")],
        [("much more crowded", "B1", "densely populated", "C1", "collocation", "پرجمعیت", "Tehran has become densely populated."),
         ("find a job", "A2", "seek better job prospects", "B2", "collocation", "دنبال فرصت شغلی بهتر رفتن", "Graduates move away to seek better job prospects.")],
        "The most obvious change is that our cities have become densely populated, largely because young people move there to seek better job prospects. That has meant more tower blocks and fewer green spaces. Having said that, public transport has improved enormously. If governments invested more in smaller towns, far fewer people would feel they had to leave."),
}
STUDENT_ANSWERS = [  # days ago, topic, input, bands (fluency, vocabulary, grammar, pronunciation)
    (54, "hometown", "text", (5.0, 5.0, 4.5, 0)), (47, "work", "voice", (5.0, 5.5, 5.0, 5.5)),
    (38, "music", "voice", (5.5, 5.5, 5.0, 6.0)), (29, "teacher", "voice", (6.0, 6.0, 5.5, 6.0)),
    (17, "hometown", "voice", (6.0, 6.0, 6.0, 6.5)), (9, "trip", "voice", (6.5, 6.5, 6.0, 6.5)),
    (4, "cities", "text", (6.5, 7.0, 6.5, 0)), (0, "music", "voice", (7.0, 6.5, 6.5, 7.0)),
]
ESSAY1 = ("The line graph shows the percentage of people who went to work by bicycle in three European cities between 2000 and 2020.\n\n"
          "Overall, cycling became more popular in Northport and Easton, while in Westfield it stayed almost the same. Northport had the highest figure in all the period.\n\n"
          "In 2000, 22% of commuters in Northport cycled to work. This number rised steadily to 31% in 2010 and reached 44% in 2020, which is double of the first figure. Easton started from only 5%, but it grew quickly and finished at 28%.\n\n"
          "In contrast, the percentage in Westfield fluctuated slightly between 14% and 17% during the whole period. In 2000 Westfield was three times higher than Easton, however by 2020 Easton had overtaken it by 11 percent.")
ESSAY2 = ("Nowadays many people works from home instead of going to an office. In my opinion, the advantages of this change are more than its disadvantages.\n\n"
          "The first advantage is that employees save a lot of time and money. For example, a person who live far from the office can spend two hours in traffic every day. If they work at home, they can use this time for their family or for exercise. In addition, companies can rent smaller offices and reduce their costs.\n\n"
          "However, there are some problems. Some people feel lonely because they do not see their colleagues. It is also difficult to stop working when your office is your living room. Although these problems are real, but they can be solved by meeting one or two days a week and by having fixed working hours.\n\n"
          "In conclusion, I believe that working from home brings more benefits than drawbacks, because it gives people more time and saves money. The best solution for many companies is a mix of home and office.")
WRITING = [  # days ago, prompt, minutes, bands (task, coherence, vocabulary, grammar), text, mistakes
    (41, "t1-cycling-commute", 24, (5.5, 5.5, 5.5, 5.0), ESSAY1,
     [("This number rised steadily", "This figure rose steadily", "گذشته‌ی rise می‌شود rose و برای درصد figure دقیق‌تر است.", "verb_tense"),
      ("double of the first figure", "double the first figure", "بعد از double حرف of نمی‌آید.", "prepositions"),
      ("in all the period", "throughout the period", "throughout برای کل یک دوره طبیعی‌تر است.", "prepositions")]),
    (12, "t2-remote-work", 41, (6.5, 6.5, 6.0, 6.0), ESSAY2,
     [("many people works", "many people work", "people جمع است و فعل s نمی‌گیرد.", "subject_verb_agreement"),
      ("a person who live far", "a person who lives far", "فاعل مفرد است، پس فعل s می‌گیرد.", "subject_verb_agreement"),
      ("Although these problems are real, but they", "Although these problems are real, they", "although و but با هم در یک جمله نمی‌آیند.", "linking_coherence")]),
]
NOTES_FA = {
    "fluency_coherence": "جواب را راحت دنبال می‌کنی، ولی بین ایده‌ها بیشتر از چند کلمه‌ی ربط تکراری استفاده کن.",
    "lexical_resource": "کلمه‌هایت مناسب موضوع است. چند ترکیب دقیق‌تر نمره‌ات را بالا می‌برد.",
    "grammar": "جمله‌های ساده درست‌اند. زمان فعل‌ها و هماهنگی فاعل و فعل هنوز جای کار دارد.",
    "pronunciation": "بیشتر کلمه‌ها واضح‌اند. به تکیه‌ی کلمه‌های بلند توجه کن.",
    "task_response": "به همه‌ی بخش‌های سؤال جواب داده‌ای، ولی مثال‌ها می‌توانند مشخص‌تر باشند.",
    "coherence_cohesion": "پاراگراف‌بندی روشن است و هر پاراگراف یک ایده‌ی اصلی دارد.",
}


class Prepared:
    """Stands in for the AI: gives back whatever was put in `out`."""
    name, model, out = "demo", "demo", None

    async def generate(self, **_):
        return self.out


def _note(key: str, band: float) -> s.CriterionFeedback:
    return s.CriterionFeedback(band=band, comment=NOTES_FA[key])


def _fixes(mistakes) -> dict:
    return {"corrections": [s.Correction(original=a, corrected=b, explanation=w, natural_alternative="") for a, b, w, _ in mistakes],
            "grammar_issues": [s.GrammarIssueOut(category=c, original=a, correction=b, explanation=w) for a, b, w, c in mistakes]}


def _upgrades(rows) -> list:
    return [s.VocabularyUpgrade(original=o, original_level=ol, upgrade=u, level=l, type=t, meaning=m, example=e)
            for o, ol, u, l, t, m, e in rows]


def _profile(band: float) -> s.LexicalProfile:
    level = "B1" if band <= 6 else "B2"
    return s.LexicalProfile(level=level, next_level="B2" if level == "B1" else "C1",
                            summary=f"بیشتر کلمه‌هایت در سطح {level} است.",
                            words=[s.WordLevel(word=w, level=l) for w, l in (("friendly", "A2"), ("confident", "B1"), ("improve", "B1"))])


PRIORITIES = ["زمان گذشته را تا آخر جواب ثابت نگه دار.", "هر ایده را با یک مثال مشخص کامل کن."]
STRENGTHS = ["مستقیم به سؤال جواب می‌دهی.", "مثال‌هایت شخصی و باورپذیر است."]


def _speaking(topic: str, bands, voice: bool):
    _, _, text, mistakes, ups, model = SPEAKING[topic]
    fc, lr, gr, pr = bands
    kw = dict(is_relevant=True, **_fixes(mistakes), lexical_profile=_profile(lr), fluency_coherence=_note("fluency_coherence", fc),
              lexical_resource=_note("lexical_resource", lr), grammar=_note("grammar", gr), strengths=STRENGTHS,
              priorities=PRIORITIES, vocabulary_upgrades=_upgrades(ups), model_answer=model,
              follow_up_questions=["Has it changed much recently?", "Would you recommend it to other people?"], limitations="")
    if not voice:
        return s.EvaluationOutput(**kw)
    return s.VoiceEvaluationOutput(**kw, transcript=text, pronunciation=_note("pronunciation", pr), pronunciation_issues=[
        s.PronunciationIssue(word="comfortable", issue="چهار بخشی گفته شد", tip="سه بخش دارد: KUMF-tuh-bul")])


def _wav() -> bytes:
    b = io.BytesIO()
    with wave.open(b, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(12000); w.writeframes(bytes(12000))
    return b.getvalue()


EVALUATION = """Speaking mock test evaluation
Fluency and Coherence: 6. You keep talking, but you often stop to search for words in Part 3.
Lexical Resource: 6. Good topic words for travel. "Very very good" came up five times.
Grammar: 5. Past tenses slip: "Last year I go to Yazd" should be "Last year I went to Yazd".
Pronunciation: 7. Clear and easy to follow.
Overall: 6. Before the exam, practise telling past stories and giving two reasons for each opinion."""


def _docx(text: str) -> bytes:
    """The smallest file Word opens."""
    b, w = io.BytesIO(), "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
    body = "".join(f'<w:p><w:r><w:t xml:space="preserve">{escape(x)}</w:t></w:r></w:p>' for x in text.splitlines())
    head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" '
                   'ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" '
                   f'ContentType="{DOCX}.main+xml"/></Types>')
        z.writestr("_rels/.rels", head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" '
                   'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
        z.writestr("word/document.xml", f'{head}<w:document xmlns:w="{w}"><w:body>{body}</w:body></w:document>')
    return b.getvalue()


def remove(db) -> int:
    db.execute(delete(MockSlot).where(MockSlot.teacher_id.in_(select(User.id).where(User.email == TEACHER))))
    db.execute(delete(Club).where(Club.name == CLUB))
    n = db.execute(delete(User).where(User.email.in_(EMAILS))).rowcount
    db.commit()
    return n


def add(db) -> None:
    from fastapi.testclient import TestClient

    from app.ai.provider import get_provider
    from app.api.routes.simulator import key as answer_key
    from app.core.ratelimit import limiter
    from app.main import app
    from app.seed import papers, simulator

    ai = Prepared()
    app.dependency_overrides[get_provider] = lambda: ai
    now = datetime.now(timezone.utc)
    ids: dict[str, int] = {}
    clients: dict[str, TestClient] = {}

    def call(email: str, method: str, path: str, ago: float = 0, **kw):
        """One request as a demo account; what it created is then dated `ago` days back."""
        limiter.reset()
        t0 = datetime.now(timezone.utc)
        r = clients[email].request(method, "/api" + path, **kw)
        if r.status_code >= 400:
            raise RuntimeError(f"{method} {path}: {r.status_code} {r.text[:300]}")
        if ago:
            at, mine = now - timedelta(days=ago), list(ids.values())
            for m in (PracticeSession, GrammarIssue, VocabularyItem, WritingAnswer, SimAttempt, MockTest, TeacherNote,
                      Notification, ClubPost, RoomMessage):
                db.execute(update(m).where(m.user_id.in_(mine), m.created_at >= t0).values(created_at=at))
            db.execute(update(Answer).where(Answer.created_at >= t0, Answer.session_id.in_(
                select(PracticeSession.id).where(PracticeSession.user_id.in_(mine)))).values(created_at=at))
            db.execute(update(MockTest).where(MockTest.user_id.in_(mine), MockTest.finished_at >= t0).values(finished_at=at))
            db.execute(update(ContentProgress).where(ContentProgress.user_id.in_(mine), ContentProgress.completed_at >= t0)
                       .values(completed_at=at))
            db.commit()
        return r.json() if r.content else None

    # ---- accounts
    people = {STUDENT: ("Ali Rezaei", "دانشجوی معماری. هدفم نمره‌ی ۷ است.", 7.0), NEW: ("Mina Demo", "", 7.0),
              TEACHER: ("Bita Teacher", "", 8.0), **FRIENDS}
    for i, (email, (name, bio, target)) in enumerate(people.items()):
        c = clients[email] = TestClient(app)
        limiter.reset()
        r = c.post("/api/auth/register", json={"name": name, "email": email, "password": PASSWORD})
        if r.status_code != 201:
            raise RuntimeError(r.text)
        ids[email] = r.json()["id"]
        if email == NEW:
            continue
        call(email, "POST", "/account/onboarding", json={"skip": True})
        call(email, "PATCH", "/account", json={"bio": bio, "target_band": target, "avatar": f"a{i}",
                                               "discoverable": email in FRIENDS or email == STUDENT, "show_band": True})
        u = db.get(User, ids[email])
        u.created_at = now - timedelta(days=60 - i)
        u.email_verified = True
        if email == TEACHER:
            u.is_admin = True
        if email == STUDENT:
            u.plan, u.premium_until = "premium", now + timedelta(days=71)
            u.exam_date, u.exam_type, u.weak_skill = date.today() + timedelta(days=6), "academic", "writing"
            u.level_cefr, u.level_at = "B1", now - timedelta(days=55)
            db.add(Payment(user_id=u.id, provider="zarinpal", interval="3", amount=270000, currency="IRT", status="paid",
                           authority=f"DEMO-{u.id}", ref_id="DEMO", created_at=now - timedelta(days=20), paid_at=now - timedelta(days=20)))
    db.commit()

    def question(topic: str) -> Question:
        part, text = SPEAKING[topic][:2]
        return (db.scalar(select(Question).where(Question.text == text).limit(1))
                or db.scalar(select(Question).where(Question.part == part, Question.is_active.is_(True)).limit(1)))

    def speak(email, topic, voice, bands, ago, retry_of=None):
        ai.out = _speaking(topic, bands, voice)
        text, q = SPEAKING[topic][2], question(topic)
        if not voice:
            return call(email, "POST", "/practice/answers", ago, json={"question_id": q.id, "text": text, "feedback_language": "fa",
                                                                       "retry_of": retry_of})
        seconds = len(text.split()) / (95 + bands[0] * 5) * 60
        return call(email, "POST", "/practice/voice-answers", ago, files={"audio": ("a.wav", _wav(), "audio/wav")},
                    data={"question_id": str(q.id), "feedback_language": "fa", "duration_seconds": f"{seconds:.1f}",
                          "pauses": str(round(12 - bands[0])), "long_pauses": str(max(0, round(7 - bands[0]))),
                          **({"retry_of": str(retry_of)} if retry_of else {})})

    # ---- speaking
    done = {}
    for ago, topic, how, bands in STUDENT_ANSWERS:
        done[topic] = speak(STUDENT, topic, how == "voice", bands, ago, retry_of=done[topic]["id"] if topic in done else None)
    call(STUDENT, "PUT", f"/answers/{done['teacher']['id']}/highlights", json={"highlights": [{"start": 60, "end": 78, "kind": "collocation"}]})
    for i, email in enumerate(FRIENDS):
        for j, topic in enumerate(("hometown", "work", "trip")[:2 + i % 2]):
            b = 5.5 + (i + j) % 3 * 0.5
            speak(email, topic, False, (b, b, b - 0.5, 0), 20 - 6 * j - i)

    # ---- older AI reports of mock tests, and tests with the teacher
    order = ["hometown", "work", "music", "hometown", "teacher", "cities", "cities", "cities"]
    qs = [{"question_id": q.id, "part": q.part, "text": q.text, "cue_points": q.cue_points or []} for q in map(question, order)]
    for ago, b in ((33, 5.5), (6, 6.5)):
        said = [SPEAKING[k][2] for k in order]
        mistakes = SPEAKING["teacher"][3] + SPEAKING["cities"][3]
        bands = {"fluency_coherence": b, "lexical_resource": b, "grammar": b - 0.5, "pronunciation": b + 0.5}
        answers = [speaking_metrics(x, len(x.split()) / 2.1, 4, 1) for x in said]
        total = {k: sum(a[k] for a in answers) for k in ("words", "fillers", "duration_seconds", "pauses", "long_pauses")}
        at = now - timedelta(days=ago)
        m = MockTest(user_id=ids[STUDENT], status="done", questions=qs, overall_band=b, bands=bands, provider="demo", created_at=at, finished_at=at,
                     metrics={"answers": answers, "total": {**total, "wpm": round(total["words"] / (total["duration_seconds"] / 60))}},
                     feedback={"is_relevant": True, "feedback_language": "fa", "criteria": {k: _note(k, v).model_dump() for k, v in bands.items()},
                               "part_comments": {"1": "جواب‌ها کوتاه و روشن‌اند. یک جمله‌ی توضیح اضافه کن.",
                                                 "2": "داستان ترتیب خوبی دارد و تقریباً دو دقیقه کامل حرف زدی.",
                                                 "3": "نظرت روشن است، ولی دلیل‌ها را بیشتر باز کن."},
                               "examiner_summary": "در هر سه بخش راحت حرف می‌زنی. برای نمره‌ی بالاتر، زمان فعل‌ها را دقیق‌تر کن و در پارت ۳ جواب‌های بلندتری بده.",
                               "strengths": STRENGTHS, "priorities": PRIORITIES,
                               "corrections": [c.model_dump() for c in _fixes(mistakes)["corrections"]],
                               "vocabulary_upgrades": [x.model_dump() for x in _upgrades(SPEAKING["cities"][4])],
                               "pronunciation_issues": [{"word": "architecture", "issue": "تکیه روی بخش اشتباه", "tip": "AR-ki-tek-cher"}],
                               "transcripts": said, "limitations": ""})
        db.add(m)
        db.commit()
        mock_id = m.id

    def open_time(days: float) -> int:
        at = (now + timedelta(days=days)).replace(minute=0, second=0, microsecond=0)
        return call(TEACHER, "POST", "/studio/mock-slots", json={"starts_at": at.isoformat()})["id"]

    slots = [open_time(d) for d in (1, 2, 2.1, 3, 4, 4.2, 5)]
    for slot, who in ((slots[0], STUDENT), (slots[1], list(FRIENDS)[0]), (slots[2], STUDENT)):
        call(who, "POST", f"/mock-slots/{slot}/book")
        if slot != slots[1]:  # the friend's payment still waits for the teacher
            call(TEACHER, "POST", f"/studio/mock-slots/{slot}/paid", json={"user_id": ids[who]})
    call(TEACHER, "PUT", f"/studio/mock-slots/{slots[2]}/link", json={"link": "https://meet.google.com/demo-link"})
    call(TEACHER, "POST", f"/studio/mock-slots/{slots[0]}/evaluation", files={"file": ("Speaking evaluation.docx", _docx(EVALUATION), DOCX)},
         data={"overall": 6, "fluency_coherence": 6, "lexical_resource": 6, "grammar": 5, "pronunciation": 7})
    db.execute(update(MockSlot).where(MockSlot.id == slots[0]).values(starts_at=now - timedelta(days=4), evaluated_at=now - timedelta(days=3)))
    db.commit()

    # ---- writing
    for ago, prompt, minutes, (tr, cc, lr, gr), text, mistakes in WRITING:
        ai.out = s.WritingEvaluationOutput(
            is_relevant=True, task_response=_note("task_response", tr), coherence_cohesion=_note("coherence_cohesion", cc),
            lexical_resource=_note("lexical_resource", lr), grammar=_note("grammar", gr),
            examiner_summary="متن ساختار روشنی دارد و خواندنش راحت است. چند خطای تکراری گرامر جلوی نمره‌ی بالاتر را گرفته.",
            strengths=["پاراگراف‌بندی مرتب", "نتیجه‌گیری روشن"], priorities=PRIORITIES, **_fixes(mistakes),
            paragraph_notes=[s.ParagraphNote(paragraph=i + 1, comment=c) for i, c in enumerate(
                ("موضوع را با کلمه‌های خودت گفته‌ای.", "ایده‌ی اصلی روشن است.", "جزئیات خوب انتخاب شده‌اند.", "جمع‌بندی با بقیه‌ی متن هماهنگ است."))],
            vocabulary_upgrades=_upgrades([("a lot of time", "A1", "a considerable amount of time", "B2", "collocation", "زمان قابل توجه",
                                            "Employees save a considerable amount of time.")]),
            lexical_profile=_profile(lr), model_answer=text.replace(mistakes[0][0], mistakes[0][1]).replace(mistakes[1][0], mistakes[1][1])
            .replace(mistakes[2][0], mistakes[2][1]), limitations="")
        w = call(STUDENT, "POST", "/writing/evaluate", ago, json={"prompt_id": prompt, "text": text, "mode": "exam" if ago < 20 else "practice",
                                                                  "seconds": minutes * 60, "feedback_language": "fa"})
    call(STUDENT, "PUT", f"/writing/answers/{w['id']}/highlights", json={"highlights": [{"start": 0, "end": 8, "kind": "collocation"}]})

    # ---- reading and listening: real answers, with every n-th one wrong (a spelling slip where it is a word)
    if not papers.BY_ID:
        papers.load()
    test_id = None
    for skill in ("reading", "listening"):
        slugs = [slug for p in papers.PAPERS for sk, slug in p["sections"].items() if sk == skill][:3]
        for ago, every, slug in zip((36, 19, 5), (2, 3, 5), slugs):
            answers = {n: k["shown"] if int(n) % every else (k["shown"][:-2] + k["shown"][-1] if len(k["shown"]) > 3 else "")
                       for n, k in answer_key(simulator.BY_SLUG[slug]).items()}
            test_id = call(STUDENT, "POST", f"/simulator/tests/{slug}/submit", ago, json={"answers": answers, "mode": "exam"})["id"]

    # ---- AI coach
    ai.out = s.CoachOutput(
        summary="در دو ماه گذشته نمره‌ی اسپیکینگت از ۵ به ۶٫۵ رسیده. بیشترین خطای تکراری‌ات زمان فعل و هماهنگی فاعل و فعل است.",
        focus=[s.CoachFocus(skill="speaking", title="زمان گذشته در پارت ۲", why="در چند جواب، وسط داستان به زمان حال برگشته‌ای.", practice="یک خاطره را فقط با فعل گذشته تعریف کن."),
               s.CoachFocus(skill="writing", title="هماهنگی فاعل و فعل", why="در هر دو نوع تمرین تکرار شده است.", practice="تمرین اشتباه‌هایت را در صفحه‌ی تحلیل‌ها انجام بده."),
               s.CoachFocus(skill="listening", title="املای جواب‌ها", why="چند جواب درست را به خاطر املا از دست داده‌ای.", practice="بعد از هر آزمون، کلمه‌های غلط را سه بار بنویس.")],
        plan=[s.CoachDay(day=d, skill=k, task=t, minutes=m, focus=f) for d, k, t, m, f in (
            (1, "speaking", "یک کارت پارت ۲ درباره‌ی سفر", 20, 1), (2, "grammar", "تمرین اشتباه‌های خودت", 15, 2),
            (3, "listening", "یک بخش لیسنینگ و مرور املا", 30, 3), (4, "writing", "یک تسک ۲ در ۴۰ دقیقه", 45, 2),
            (5, "vocabulary", "مرور فلش‌کارت‌ها", 10, 1), (6, "reading", "یک متن ریدینگ با زمان", 20, 3), (7, "speaking", "آزمون آزمایشی کامل", 15, 1))])
    call(STUDENT, "POST", "/insights/coach", json={"feedback_language": "fa"})

    # ---- words, cards, stories, own topic group, listening library, missions
    words = [("resilient", "B2", "able to recover quickly from problems"), ("commute", "B1", "to travel to work every day"),
             ("take for granted", "C1", "to not value something because it is always there"), ("breathtaking", "B2", "extremely beautiful"),
             ("sustainable", "B2", "able to continue without harming nature"), ("get the hang of", "B2", "to learn how to do something")]
    items = [call(STUDENT, "POST", "/vocabulary", 0 if i < 3 else 10 + i, json={"term": t, "meaning": m}) for i, (t, _, m) in enumerate(words)]
    for (_, level, _), it in zip(words, items):
        db.execute(update(VocabularyItem).where(VocabularyItem.id == it["id"]).values(level=level))
    db.commit()
    deck = call(STUDENT, "POST", "/vocabulary/decks", json={"name": "Part 3 words", "item_ids": [x["id"] for x in items]})
    call(STUDENT, "POST", "/vocabulary/review", json={"deck_id": deck["id"], "results": [{"id": x["id"], "known": i % 3 > 0} for i, x in enumerate(items)]})
    call(STUDENT, "POST", "/stories", json={"title": "Lost in the fog", "body": SPEAKING["trip"][2], "topic_ids": []})
    call(STUDENT, "POST", "/stories", json={"title": "The day I told a story", "body": SPEAKING["teacher"][2].removeprefix("Um "), "topic_ids": []})
    call(STUDENT, "POST", "/groups", json={"name": "Weak topics", "topic_ids": [], "question_ids": [question(k).id for k in ("work", "teacher", "cities")]})
    for ago, x in zip((15, 8, 0), call(STUDENT, "GET", "/listen")["items"]):
        call(STUDENT, "POST", f"/listen/{x['slug']}/complete", ago)
    me = ids[STUDENT]
    for i in range(4):
        db.add(UsageEvent(user_id=me, kind="dictionary_lookup"))
    for i in range(1, 8):  # past weeks' missions: enough points to try a reward
        y, wk, _ = (now - timedelta(weeks=i)).isocalendar()
        for k, pts in (("weekly_answers", 40), ("weekly_parts", 30), ("weekly_voice", 20)):
            db.add(PointsEvent(user_id=me, kind="mission", ref=f"mission:{k}:{y}-W{wk:02d}", points=pts, created_at=now - timedelta(weeks=i)))
    y, wk, _ = now.isocalendar()  # this week's quiz: friends have played, the student hasn't yet
    for i, email in enumerate(FRIENDS):
        right = 9 - i
        db.add(VocabQuizAttempt(user_id=ids[email], week=f"{y}-W{wk:02d}", correct=right, score=right * (130 - i * 4), finished_at=now,
                                answers=[{"choice": "", "correct": n < right, "ms": 3000, "points": (130 - i * 4) if n < right else 0} for n in range(10)]))
    db.commit()

    # ---- clubs, rooms, partners, reviews
    sara, reza, niloofar, amir, maryam = FRIENDS
    club = call(TEACHER, "POST", "/clubs", json={"name": CLUB, "description": "Short speaking practice every evening. Share an answer and get kind, useful comments."})["id"]
    for email in (STUDENT, *FRIENDS):
        call(email, "POST", f"/clubs/{club}/join")
    p1 = call(sara, "POST", f"/clubs/{club}/posts", 2, json={"body": "How do you keep talking for two minutes in Part 2? I always stop after one."})
    call(maryam, "POST", f"/clubs/{club}/posts", 1.8, json={"body": "I tell it as a story: where, who, a problem, how it ended.", "parent_id": p1["id"]})
    p2 = call(STUDENT, "POST", f"/clubs/{club}/posts", 1, json={"body": "My answer about a trip to Gilan. Any ideas for a better ending?", "shared_answer_id": done["trip"]["id"]})
    call(reza, "POST", f"/clubs/{club}/posts", 0.5, json={"body": "Lovely story! End with how you feel about it now.", "parent_id": p2["id"]})
    for email in (sara, niloofar, amir):
        call(email, "PUT", f"/posts/{p2['id']}/reaction", json={"value": 1})
    room = call(sara, "POST", "/rooms", json={"title": "Part 1 warm-up", "club_id": club, "question_id": question("music").id})["id"]
    call(STUDENT, "POST", f"/rooms/{room}/join")
    call(sara, "POST", f"/rooms/{room}/messages", json={"body": "Hi! Shall we start with music?"})
    call(STUDENT, "POST", f"/rooms/{room}/messages", json={"body": "Yes, you go first."})
    call(reza, "POST", "/rooms", json={"title": "Part 3 debate: city life", "club_id": club, "question_id": question("cities").id,
                                       "scheduled_at": (now + timedelta(days=1)).isoformat()})
    req = call(niloofar, "POST", "/partners/requests", 3, json={"to_user_id": me, "message": "سلام! با هم پارت ۲ تمرین کنیم؟"})
    call(STUDENT, "POST", f"/partners/requests/{req['request_id']}/accept", 2.5)
    call(amir, "POST", "/partners/requests", json={"to_user_id": me, "message": "Want to practise together this week?"})
    for email, stars, text in ((sara, 5, "بازخوردها دقیق است و دقیقاً می‌گوید کجای جمله‌ام اشتباه بود."), (maryam, 5, "The mock test felt close to the real one, and the report was easy to follow."),
                               (reza, 4, "تمرین لیسنینگ عالی است. کاش باشگاه‌ها شلوغ‌تر بود.")):
        call(email, "PUT", "/reviews/mine", json={"rating": stars, "text": text, "context": ""})

    # ---- teacher comments
    for ago, body in ((8, {"kind": "speaking", "item_id": done["trip"]["id"], "text": "داستانت خیلی زنده بود. دفعه‌ی بعد پایانش را کامل‌تر کن."}),
                      (6, {"kind": "mock", "item_id": mock_id, "text": "پارت ۳ نسبت به قبل خیلی بهتر شده."}),
                      (3, {"kind": "writing", "item_id": w["id"], "text": "استدلالت روشن است. قبل از تحویل، فقط فعل‌ها را یک بار مرور کن."}),
                      *(((2, {"kind": "test", "item_id": test_id, "text": "بیشتر خطاها املایی بود. فهرست کلمه‌ها را مرور کن."}),) if test_id else ()),
                      (0, {"kind": "general", "text": "این هفته روی زمان گذشته کار کن. پیشرفتت عالی است."})):
        call(TEACHER, "POST", f"/studio/members/{me}/notes", ago, json=body)
    app.dependency_overrides.pop(get_provider)


def main(argv: list[str]) -> int:
    st = get_settings()
    if st.is_production or not st.database_url.startswith("sqlite"):
        print("Demo learners are only for a local SQLite database. Nothing was changed.")
        return 1
    with SessionLocal() as db:
        gone = remove(db)
        if "--remove" in argv:
            print(f"Removed {gone} demo accounts and everything they made.")
            return 0
        try:
            add(db)
        except Exception:
            db.rollback()
            remove(db)  # never leave a half-made set behind
            raise
        print(f"Added {len(EMAILS)} demo accounts. The addresses and the password are at the top of app/seed/demo.py.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
