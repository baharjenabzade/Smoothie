/** IELTS centres in Iran for the map page. Checked on 26 December 2026 against irsafam.org, ieltstehran.com and IDP's centre list. */
export const CENTERS_CHECKED = "2026-12-26";

type Text = { fa: string; en: string };
export type City = "tehran" | "isfahan" | "mashhad" | "shiraz";
export type Center = {
  name: Text; address: Text; phone: string; email?: string; site?: string; hours?: Text;
  /** something a visitor should know before trusting the entry */
  note?: Text;
};

/** The tip of each city's pin on /centers-map.webp, in % of the picture. */
export const CITIES: Record<City, { name: Text; x: number; y: number; centers: Center[] }> = {
  tehran: {
    name: { fa: "تهران", en: "Tehran" }, x: 45.8, y: 35, centers: [
      {
        name: { fa: "ایرسافام", en: "IRSAFAM" },
        address: { fa: "خیابان شریعتی، بالاتر از پل صدر، خیابان شهید میرزاپور، قلندری شمالی، بن‌بست ساناز، پلاک ۳", en: "No. 3, Sanaz Dead End, North Ghalandari St, Mirzapour St, above Sadr Bridge, Shariati St" },
        phone: "02175292", email: "ielts@irsafam.com", site: "https://irsafam.org",
        hours: { fa: "شنبه تا چهارشنبه ۸ تا ۱۳ و ۱۴ تا ۱۶، پنجشنبه ۸ تا ۱۲", en: "Sat to Wed 8:00–13:00 and 14:00–16:00, Thu 8:00–12:00" },
      },
      {
        name: { fa: "آیلتس تهران", en: "IELTS Tehran" },
        address: { fa: "خیابان شریعتی، مترو قلهک، خیابان کدویی، کوچه کارون، ساختمان آیلتس تهران", en: "IELTS Tehran Building, Karoon Alley, Kadouei St, Qolhak metro, Shariati St" },
        phone: "02191008007", email: "info@ieltstehran.com", site: "https://ieltstehran.com",
        hours: { fa: "شنبه تا پنجشنبه، ۹:۳۰ تا ۱۶:۳۰", en: "Sat to Thu, 9:30–16:30" },
      },
      {
        name: { fa: "عصر دین و دانش (ADD)", en: "ADD (Asr-e Din-o Danesh)" },
        address: { fa: "خیابان ولیعصر، ضلع شمالی پارک ساعی، کوچه ساعی ۱، بن‌بست دانش", en: "Danesh Dead End, Saei 1 Alley, north side of Saei Park, Valiasr St" },
        phone: "02188644690",
        note: { fa: "نتوانستیم سایت این مرکز را باز کنیم؛ اطلاعاتش از فهرست‌های دیگر است.", en: "We couldn't open this centre's website, so these details come from other listings." },
      },
    ],
  },
  isfahan: {
    name: { fa: "اصفهان", en: "Isfahan" }, x: 47.8, y: 50, centers: [
      {
        name: { fa: "ایرسافام اصفهان", en: "IRSAFAM Isfahan" },
        address: { fa: "چهارباغ بالا، مجتمع پارسیان، طبقه اول، پلاک ۳۰۸", en: "No. 308, First Floor, Parsian Building, Chahar Bagh Bala" },
        phone: "02175292", email: "ielts@irsafam.com", site: "https://irsafam.org",
        note: { fa: "این شعبه در صفحه تماس ایرسافام نیست. قبل از رفتن حتماً زنگ بزن.", en: "IRSAFAM's contact page doesn't list this branch. Call before you go." },
      },
    ],
  },
  mashhad: {
    name: { fa: "مشهد", en: "Mashhad" }, x: 71.4, y: 35.2, centers: [
      {
        name: { fa: "ایرسافام مشهد", en: "IRSAFAM Mashhad" },
        address: { fa: "بلوار صارمی، بین صارمی ۷ و ۹، پلاک ۱۹", en: "No. 19, between Saremi 7 and 9, Saremi Blvd" },
        phone: "02175292", email: "ielts@irsafam.com", site: "https://irsafam.org",
        note: { fa: "این شعبه در صفحه تماس ایرسافام نیست. قبل از رفتن حتماً زنگ بزن.", en: "IRSAFAM's contact page doesn't list this branch. Call before you go." },
      },
    ],
  },
  shiraz: {
    name: { fa: "شیراز", en: "Shiraz" }, x: 50.4, y: 65, centers: [
      {
        name: { fa: "آیلتس تهران، شیراز (نوین آزمون برسام)", en: "IELTS Tehran, Shiraz (Novin Azmoon Barsam)" },
        address: { fa: "معالی‌آباد، مجتمع آفتاب فارس، بخش اداری، طبقه ۲، اداری ۱، پلاک ۴۲۱", en: "No. 421, Office 1, 2nd Floor, Aftab Fars Complex (office section), Maali Abad" },
        phone: "07136311684", email: "info@ieltstehran.com", site: "https://ieltstehran.com/test-venues/",
        note: { fa: "سایت آیلتس تهران این‌جا را برای آزمون آزمایشی (ماک) معرفی کرده است.", en: "IELTS Tehran's website lists this venue for mock tests." },
      },
    ],
  },
};
