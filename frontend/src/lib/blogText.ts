/** The text of each post in blog.ts, by slug: sections of [heading, paragraphs]. The first heading can be empty. */
type Section = [heading: string, paragraphs: string[]];

export const TEXT: Record<string, { fa: Section[]; en: Section[] }> = {
  "ielts-speaking-score": {
    fa: [
      ["", ["آزمون اسپیکینگ ۱۱ تا ۱۴ دقیقه طول می‌کشد و سه بخش دارد. ممتحن به هر بخش جدا نمره نمی‌دهد. به کل حرف زدنت گوش می‌کند و چهار نمره می‌دهد که وزنشان برابر است. نمره اسپیکینگت از میانگین همین چهار تا به دست می‌آید."]],
      ["روانی و پیوستگی", ["یعنی بتوانی بدون مکث‌های طولانی حرف بزنی و جمله‌هایت به هم ربط داشته باشند. لازم نیست تند حرف بزنی. مکث برای فکر کردن به موضوع طبیعی است؛ مکث برای پیدا کردن کلمه است که نمره کم می‌کند.", "تمرین: به یک سؤال بخش ۱ دو بار پشت سر هم جواب بده. بار دوم معمولاً روان‌تر می‌شود و می‌فهمی کجا گیر کرده بودی."]],
      ["دامنه واژگان", ["ممتحن دنبال کلمه‌های سخت نیست. می‌خواهد ببیند منظورت را دقیق می‌گویی و اگر کلمه‌ای یادت نیامد، می‌توانی با کلمه‌های دیگر توضیحش بدهی.", "تمرین: برای هر موضوع چند ترکیب رایج یاد بگیر، مثلاً heavy traffic یا make a decision، و هر کدام را در یک جمله درباره خودت به کار ببر."]],
      ["دامنه و دقت گرامر", ["اینجا دو چیز مهم است: هم جمله‌های ساده و پیچیده را کنار هم بیاوری، هم تعداد زیادی از جمله‌هایت بی‌غلط باشند.", "تمرین: صدای خودت را ضبط کن، متنش را بنویس و فقط زمان فعل‌ها را بررسی کن. یک نوع اشتباه در هر جلسه کافی است."]],
      ["تلفظ", ["لازم نیست لهجه بریتیش یا آمریکایی داشته باشی. مهم این است که راحت فهمیده شوی و تکیه کلمه و آهنگ جمله درست باشد.", "تمرین: یک جمله کوتاه از یک گوینده بومی پخش کن و هم‌زمان با او تکرارش کن."]],
      ["از کجا شروع کنی؟", ["از معیاری که الان ضعیف‌تر است. چون هر چهار تا وزن یکسان دارند، نیم نمره بهتر شدن در تلفظ همان‌قدر می‌ارزد که در گرامر."]],
    ],
    en: [
      ["", ["The Speaking test takes 11 to 14 minutes and has three parts. The examiner doesn't score each part separately. They listen to the whole conversation and give four marks that count equally, and your Speaking band comes from the average of those four."]],
      ["Fluency and coherence", ["This is about talking without long pauses and linking your sentences so they make sense together. You don't need to speak fast. Pausing to think about the topic is natural. Pausing to hunt for a word is what costs you.", "Try this: answer the same Part 1 question twice in a row. The second try is usually smoother, and it shows you where you got stuck."]],
      ["Lexical resource", ["The examiner isn't counting difficult words. They want to hear you say exactly what you mean, and explain a word another way when you can't remember it.", "Try this: for each topic, learn a few common combinations such as heavy traffic or make a decision, and use each one in a sentence about yourself."]],
      ["Grammatical range and accuracy", ["Two things matter here: mixing simple and complex sentences, and having plenty of sentences with no mistakes at all.", "Try this: record yourself, write down what you said and check only the verb tenses. One type of mistake per session is enough."]],
      ["Pronunciation", ["You don't need a British or American accent. You need to be easy to understand, with the right word stress and natural intonation.", "Try this: play a short sentence from a native speaker and say it along with them."]],
      ["Where should you start?", ["Start with whichever of the four is weakest now. They carry equal weight, so half a band in pronunciation is worth as much as half a band in grammar."]],
    ],
  },
  "ielts-writing-task-2-plan": {
    fa: [
      ["", ["کل رایتینگ ۶۰ دقیقه است و تسک ۲ دو برابر تسک ۱ در نمره‌ات اثر دارد. پیشنهاد خود آزمون این است که حدود ۴۰ دقیقه برایش بگذاری و دست‌کم ۲۵۰ کلمه بنویسی. این تقسیم زمان را امتحان کن و بعد با سرعت خودت تنظیمش کن."]],
      ["۵ دقیقه: سؤال را بخوان و نقشه بکش", ["زیر کاری که سؤال از تو خواسته خط بکش. نظرت را می‌خواهد؟ هر دو طرف بحث را؟ علت و راه‌حل را؟ اگر به بخشی از سؤال جواب ندهی، بهترین انگلیسی هم جبرانش نمی‌کند.", "بعد نظرت را در یک جمله بنویس و برای هر پاراگراف اصلی یک ایده و یک مثال انتخاب کن."]],
      ["۵ دقیقه: مقدمه", ["دو جمله کافی است. موضوع را با کلمه‌های خودت بگو و بعد جوابت را روشن بنویس. جمله‌های حفظی را ممتحن می‌شناسد و کمکی به نمره‌ات نمی‌کنند."]],
      ["۲۰ دقیقه: دو پاراگراف اصلی", ["هر پاراگراف یک ایده داشته باشد. ایده را بگو، توضیح بده چرا درست است و یک مثال بیاور. سه ایده نیمه‌کاره از یک ایده کامل ضعیف‌تر است."]],
      ["۵ دقیقه: نتیجه‌گیری", ["جوابت را با کلمه‌های دیگر تکرار کن. ایده تازه‌ای اضافه نکن. اگر وقت کم آوردی، حتی یک جمله هم بهتر از مقاله بدون پایان است."]],
      ["۵ دقیقه: بازبینی", ["دنبال اشتباه‌هایی بگرد که خودت همیشه می‌کنی: s سوم شخص، a و the، یا املای یک کلمه خاص. اگر فهرست اشتباه‌های خودت را بشناسی، پنج دقیقه کافی است."]],
    ],
    en: [
      ["", ["Writing lasts 60 minutes, and Task 2 counts twice as much as Task 1. The test itself suggests about 40 minutes and at least 250 words. Try this split, then adjust it to your own speed."]],
      ["5 minutes: read the question and plan", ["Underline what you're asked to do. Do they want your opinion, both sides of a debate, or causes and solutions? If you leave out part of the question, good English won't make up for it.", "Then write your answer in one sentence, and pick one idea and one example for each main paragraph."]],
      ["5 minutes: introduction", ["Two sentences are enough. Put the topic in your own words, then state your answer clearly. Examiners recognise memorised sentences, and they won't help your score."]],
      ["20 minutes: two main paragraphs", ["Give each paragraph one idea. State it, explain why it's true and add an example. One finished idea is stronger than three half-finished ones."]],
      ["5 minutes: conclusion", ["Repeat your answer in different words. Don't add a new idea. If you're running out of time, even one sentence is better than an essay with no ending."]],
      ["5 minutes: check", ["Look for the mistakes you always make: third-person s, a and the, or the spelling of one particular word. If you know your own list, five minutes is enough."]],
    ],
  },
  "ielts-listening-spelling": {
    fa: [
      ["", ["لیسنینگ ۴۰ سؤال دارد و هر جواب درست یک نمره است. در سؤال‌هایی که باید جواب را بنویسی، شنیدن کافی نیست. جواب باید درست هم نوشته شود."]],
      ["املا", ["اگر املای کلمه غلط باشد، آن نمره را نمی‌گیری. املای بریتیش و آمریکایی هر دو قبول است، پس colour و color فرقی ندارند.", "کلمه‌هایی که زیاد تکرار می‌شوند ارزش تمرین جدا دارند: روزهای هفته، ماه‌ها، accommodation، library و environment."]],
      ["s جمع", ["ticket و tickets دو جواب متفاوت‌اند. قبل از پخش صدا جمله را بخوان و حدس بزن جای خالی مفرد است یا جمع. وجود a یا یک عدد قبل از جای خالی معمولاً جواب را لو می‌دهد."]],
      ["تعداد کلمه", ["اگر دستور سؤال می‌گوید NO MORE THAN TWO WORDS و تو سه کلمه بنویسی، جواب غلط حساب می‌شود، حتی اگر کلمه درست هم بینشان باشد. قبل از هر بخش یک بار دستور را بخوان."]],
      ["آخر آزمون", ["در آزمون کاغذی ۱۰ دقیقه برای انتقال جواب‌ها به پاسخ‌نامه داری. در آزمون کامپیوتری ۲ دقیقه برای بازبینی داری. در هر دو، همین سه چیز را بررسی کن: املا، s جمع و تعداد کلمه. هیچ جایی را هم خالی نگذار، چون جواب غلط نمره منفی ندارد."]],
    ],
    en: [
      ["", ["Listening has 40 questions, one mark each. When you have to write the answer, hearing it isn't enough. You also have to write it correctly."]],
      ["Spelling", ["If the word is misspelled, you don't get the mark. British and American spellings are both accepted, so colour and color are equally fine.", "Words that come up often deserve their own practice: days of the week, months, accommodation, library and environment."]],
      ["Plural s", ["Ticket and tickets are two different answers. Before the recording starts, read the sentence and guess whether the gap is singular or plural. An a or a number before the gap usually gives it away."]],
      ["The word limit", ["If the instruction says NO MORE THAN TWO WORDS and you write three, the answer is wrong, even if the right word is among them. Read the instruction once before each part."]],
      ["At the end of the test", ["On paper you get 10 minutes to copy your answers to the answer sheet. On computer you get 2 minutes to check them. Either way, check the same three things: spelling, plural s and the word limit. Don't leave anything blank, because wrong answers don't lose marks."]],
    ],
  },
};
