/** The weblog's posts, newest first. Texts are in blogText.ts, which only the post page loads.
 *  A new post also needs a line in public/sitemap.xml. */
export type Two = { fa: string; en: string };
export interface Post { slug: string; date: string; minutes: number; image: string;
  /** the colour at the edge of the picture: the top of the post page continues in it */
  bg: string;
  /** the picture reaches the bottom edge (a landscape), so it isn't faded there */
  ground?: boolean;
  title: Two; excerpt: Two }

export const POSTS: Post[] = [
  {
    slug: "ielts-speaking-score", date: "2026-12-28", minutes: 3, image: "/hero/topics.webp", bg: "#ead4b4",
    title: { fa: "نمره اسپیکینگ آیلتس چطور حساب می‌شود؟", en: "How is IELTS Speaking scored?" },
    excerpt: {
      fa: "چهار معیاری که ممتحن با آن‌ها نمره می‌دهد و کاری که برای هر کدام از امروز می‌توانی بکنی.",
      en: "The four things an examiner listens for, and what you can do about each one from today.",
    },
  },
  {
    slug: "ielts-writing-task-2-plan", date: "2026-12-28", minutes: 3, image: "/hero/notes.webp", bg: "#e7d3b7",
    title: { fa: "۴۰ دقیقه تسک ۲ رایتینگ را چطور تقسیم کنیم؟", en: "How to spend your 40 minutes on Writing Task 2" },
    excerpt: {
      fa: "یک برنامه ساده برای فکر کردن، نوشتن و بازبینی، تا آخر وقت مقاله‌ات نصفه نماند.",
      en: "A simple plan for thinking, writing and checking, so your essay is finished when time runs out.",
    },
  },
  {
    slug: "ielts-listening-spelling", date: "2026-12-28", minutes: 2, image: "/hero/history.webp", bg: "#ecdfcb", ground: true,
    title: { fa: "جواب را شنیدی، ولی نمره‌اش را نگرفتی", en: "You heard the answer but lost the mark" },
    excerpt: {
      fa: "املا، s جمع و تعداد کلمه: سه اشتباه کوچک که در لیسنینگ نمره کم می‌کنند.",
      en: "Spelling, plural s and the word limit: three small mistakes that cost marks in Listening.",
    },
  },
];
