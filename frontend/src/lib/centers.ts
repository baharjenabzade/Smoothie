/** IELTS centres in Iran for the map page. The list is testinno.ir/ielts-centers (26 December 2026); hours come from irsafam.org and ieltstehran.com. */
export const CENTERS_CHECKED = "2026-12-26";

type Text = { fa: string; en: string };
export type City = "tehran" | "zanjan" | "isfahan" | "mashhad" | "shiraz";
export type Center = {
  name: Text; address: Text; phone: string; email?: string; site?: string; hours?: Text;
  /** something a visitor should know before trusting the entry */
  note?: Text;
};

const IRSAFAM = { phone: "02175292", email: "ielts@irsafam.com", site: "https://irsafam.org" };
const IELTS_TEHRAN = { phone: "02191008007", email: "info@ieltstehran.com", site: "https://ieltstehran.com" };

/** The tip of each city's pin on /centers-map.webp, in % of the picture. `left` puts the name on the pin's left. */
export const CITIES: Record<City, { name: Text; x: number; y: number; left?: boolean; centers: Center[] }> = {
  tehran: {
    name: { fa: "تهران", en: "Tehran" }, x: 45.8, y: 35, centers: [
      {
        ...IELTS_TEHRAN, name: { fa: "آیلتس تهران (قلهک)", en: "IELTS Tehran (Gholhak)" },
        address: { fa: "خیابان شریعتی، مترو قلهک، خیابان کدویی، کوچه کارون، ساختمان آیلتس تهران", en: "IELTS Tehran Building, Karoon Alley, Kadouei St, Gholhak metro, Shariati St" },
        hours: { fa: "شنبه تا پنجشنبه، ۹:۳۰ تا ۱۶:۳۰", en: "Sat to Thu, 9:30–16:30" },
      },
      {
        ...IELTS_TEHRAN, name: { fa: "آیلتس تهران (فرمانیه)", en: "IELTS Tehran (Farmanieh)" },
        address: { fa: "فرمانیه غربی، بین خیابان‌های آقایی و آریا، پلاک ۱۱۸، ساختمان نامی، طبقه سوم", en: "3rd Floor, Nami Building, No. 118, between Aghaei St and Aria St, West Farmanieh" },
      },
      {
        ...IRSAFAM, name: { fa: "ایرسافام", en: "IRSAFAM" },
        address: { fa: "خیابان شریعتی، بالاتر از پل صدر، خیابان شهید میرزاپور، قلندری شمالی، بن‌بست ساناز، پلاک ۳", en: "No. 3, Sanaz Dead End, North Ghalandari St, Mirzapour St, above Sadr Bridge, Shariati St" },
        hours: { fa: "شنبه تا چهارشنبه ۸ تا ۱۳ و ۱۴ تا ۱۶، پنجشنبه ۸ تا ۱۲", en: "Sat to Wed 8:00–13:00 and 14:00–16:00, Thu 8:00–12:00" },
      },
      {
        ...IRSAFAM, name: { fa: "ایرسافام (مرکز سهیل)", en: "IRSAFAM (Soheil)" },
        address: { fa: "خیابان شریعتی، خیابان میرزاپور، پلاک ۱۷", en: "No. 17, Mirzapour St, Shariati St" },
      },
      {
        ...IRSAFAM, name: { fa: "ایرسافام (مرکز الوند)", en: "IRSAFAM (Alvand)" },
        address: { fa: "میدان آرژانتین، خیابان الوند، کوچه ۳۷ شرقی، پلاک ۴", en: "No. 4, 37th East Alley, Alvand St, Argentina Square" },
      },
      {
        name: { fa: "عصر دین و دانش", en: "Asre Din o Danesh" },
        address: { fa: "خیابان ولیعصر، ضلع شمالی پارک ساعی، کوچه ساعی یکم، بن‌بست دانش", en: "Danesh Dead End, Saei 1 Alley, north side of Saei Park, Valiasr St" },
        phone: "02188644690", site: "https://www.ieltsadd.ir",
      },
      {
        name: { fa: "پروشات نوین", en: "Proshot" },
        address: { fa: "خیابان شریعتی، بین حسینیه ارشاد و میرداماد، پلاک ۱۱۰۷، ساختمان البرز، طبقه ۷، واحد ۱۲", en: "Unit 12, 7th Floor, Alborz Building, No. 1107, between Hosseinieh Ershad and Mirdamad, Shariati St" },
        phone: "02122889059", site: "https://www.proshotportal.com",
      },
    ],
  },
  zanjan: {
    name: { fa: "زنجان", en: "Zanjan" }, x: 35.8, y: 28.9, left: true, centers: [
      {
        name: { fa: "آکادمی آیلتس اکسیر", en: "Exir IELTS Academy" },
        address: { fa: "جاده شهرک، بین قائم ۶ و ۸، فضای سبز، قطعه ۷", en: "Plot 7, Fazaye Sabz, between Ghaem 6 and 8, Shahrak Road" },
        phone: "02433442661", site: "https://ieltszanjan.com",
        note: { fa: "سایت آیلتس تهران این مرکز را فقط برای آزمون آزمایشی (ماک) معرفی کرده است.", en: "IELTS Tehran's website lists this centre for mock tests only." },
      },
    ],
  },
  isfahan: {
    name: { fa: "اصفهان", en: "Isfahan" }, x: 47.8, y: 50, centers: [
      {
        ...IRSAFAM, name: { fa: "ایرسافام اصفهان", en: "IRSAFAM Isfahan" },
        address: { fa: "خیابان چهارباغ بالا، مجتمع تجاری اداری پارسیان، طبقه اول، پلاک ۳۰۸", en: "No. 308, First Floor, Parsian Complex, Chahar Bagh Bala St" },
        phone: "03136244158",
      },
    ],
  },
  mashhad: {
    name: { fa: "مشهد", en: "Mashhad" }, x: 71.4, y: 35.2, centers: [
      {
        name: { fa: "دین و دانش مشهد", en: "Din o Danesh Mashhad" },
        address: { fa: "خیابان فرهاد ۲۲، پلاک ۸۸", en: "No. 88, Farhad 22 St" },
        phone: "05137608001", site: "https://www.ieltsadd.ir",
      },
    ],
  },
  shiraz: {
    name: { fa: "شیراز", en: "Shiraz" }, x: 50.4, y: 65, centers: [
      {
        name: { fa: "موسسه صدر", en: "Sadr Institute" },
        address: { fa: "قدوسی غربی، بین کوچه ۱۹ و ۱۹ الف، ساختمان آلما، طبقه سوم، واحد ۱۹", en: "Unit 19, 3rd Floor, Alma Building, between Alleys 19 and 19A, West Ghodousi St" },
        phone: "07136312300", site: "https://ieltstehran.com",
      },
    ],
  },
};
