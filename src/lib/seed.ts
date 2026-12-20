import type { AppData, Category, Goal, Race, TrainingPlan, WorkSchedule } from "./types";

export const DEFAULT_CATEGORIES: Category[] = [
  { id: "praca", name: "Praca", color: "#3b82f6", system: true, visible: true },
  { id: "trening", name: "Treningi biegowe", color: "#22c55e", system: true, visible: true },
  { id: "zawody", name: "Zawody sportowe", color: "#f97316", system: true, visible: true },
  { id: "mba", name: "Studia MBA", color: "#8b5cf6", system: true, visible: true },
  { id: "egzamin", name: "Egzaminy", color: "#ef4444", system: true, visible: true },
  { id: "rodzina", name: "Rodzina", color: "#ec4899", system: true, visible: true },
  { id: "regeneracja", name: "Regeneracja i odpoczynek", color: "#14b8a6", system: true, visible: true },
  { id: "urlop", name: "Urlop", color: "#eab308", system: true, visible: true },
  { id: "osobiste", name: "Zadania osobiste", color: "#6b7280", system: true, visible: true },
  { id: "swieto", name: "Święta i dni wolne", color: "#94a3b8", system: true, visible: true },
  { id: "nauka", name: "Nauka własna", color: "#a78bfa", system: true, visible: true },
];

export const DEFAULT_WORK: WorkSchedule = {
  enabled: true,
  weekdays: [1, 2, 3, 4, 5],
  start: "07:30",
  end: "15:30",
  remoteWeekdays: [],
  skipDates: [],
};

export const DEFAULT_TRAINING: TrainingPlan = {
  enabled: true,
  slots: [
    { weekday: 2, start: "17:00", end: "18:00", km: 10, type: "spokojne" },
    { weekday: 4, start: "17:00", end: "18:00", km: 10, type: "spokojne" },
    { weekday: 7, start: "09:00", end: "10:30", km: 15, type: "dlugie" },
  ],
  weeklyGoalKm: 35,
  yearlyGoalKm: 1500,
  goalHalfTime: "1:29:59",
};

const KORONA_SRC = [
  "https://polmaratonwarszawski.com/pl/aktualnosci/korona-polmaratonow/",
  "https://www.maratonczyk.pl/bieganie/21381-korona-polskich-polmaratonow-2027",
];
const HM = 21.0975;
const KORONA = "Korona Półmaratonów Polskich";

/** Zawody podane przez Michała + daty potwierdzone na oficjalnej liście Korony 2027 (stan: 20.12.2026). */
export const SEED_RACES_2027: Race[] = [
  {
    id: "race-warszawa-2027", name: "21. Półmaraton Warszawski", date: "2027-03-14", location: "Warszawa",
    distanceKm: HM, status: "zapisany", series: KORONA, officialUrl: "https://polmaratonwarszawski.com",
    targetTime: "", sources: KORONA_SRC, needsVerification: true,
    verificationNote: "Godzina startu do potwierdzenia na stronie organizatora.",
  },
  {
    id: "race-poznan-2027", name: "19. PKO Poznań Półmaraton", date: "2027-04-11", location: "Poznań",
    distanceKm: HM, status: "zapisany", series: KORONA, officialUrl: "https://halfmarathon.poznan.pl",
    sources: KORONA_SRC, needsVerification: true, verificationNote: "Godzina startu do potwierdzenia.",
  },
  {
    id: "race-wroclaw-2027", name: "13. Nocny Półmaraton Wrocław", date: "2027-06-12", location: "Wrocław",
    distanceKm: HM, status: "oczekuje_zapisy", series: KORONA, officialUrl: "https://mcs.wroc.pl",
    registrationOpens: "2027-01-01T11:00:00.000Z", // 1.01.2027 12:00 czasu polskiego (wg informacji Michała)
    sources: KORONA_SRC, needsVerification: true,
    verificationNote: "Bieg nocny – godzina startu do potwierdzenia. Termin otwarcia zapisów (1.01.2027, 12:00) wg Twoich informacji – sprawdź na stronie organizatora.",
  },
  {
    id: "race-gdansk-2027", name: "14. PSG GARMIN Półmaraton Gdańsk", date: "2027-09-26", location: "Gdańsk",
    distanceKm: HM, status: "zapisany", series: KORONA, sources: KORONA_SRC, needsVerification: true,
    verificationNote: "Godzina startu do potwierdzenia.",
  },
  {
    id: "race-krakow-2027", name: "13. Cracovia Półmaraton Królewski", date: "2027-10-17", location: "Kraków",
    distanceKm: HM, status: "oczekuje_zapisy", series: KORONA, sources: KORONA_SRC, needsVerification: true,
    verificationNote: "Data otwarcia zapisów nieznana – uzupełnij, gdy organizator ją poda.",
  },
  {
    id: "race-walencja-2027", name: "Medio Maratón Valencia", date: null, location: "Walencja, Hiszpania",
    distanceKm: HM, status: "oczekuje_losowanie", series: "SuperHalfs", needsVerification: true,
    verificationNote: "Data 2027 niepotwierdzona – uzupełnij po publikacji przez organizatora. Oczekujesz na losowanie uzupełniające.",
  },
  {
    id: "race-wfl-2027", name: "Wings for Life World Run – Poznań", date: "2027-05-09", startTime: "13:00",
    location: "Poznań", distanceKm: null, status: "planowany",
    officialUrl: "https://www.wingsforlifeworldrun.com/en/locations/poznan",
    sources: ["https://www.wingsforlifeworldrun.com/en/locations/poznan"], needsVerification: true,
    verificationNote: "Data i godzina (9.05.2027, 13:00) z oficjalnej strony. Strona pokazywała status „Sold out” (20.12.2026) – Twój udział do potwierdzenia.",
  },
];

/** Pozostałe imprezy Korony 2027 – tylko do listy „kwalifikujące się”, nie trafiają do kalendarza. */
export const KORONA_2027 = {
  required: 5,
  total: 10,
  deadline: "2027-11-15",
  registrationUrl: "https://online.datasport.pl/zapisy/koronapm27/",
  fee: "125 zł (wg maratonczyk.pl, opłata bezzwrotna)",
  sources: KORONA_SRC,
  events: [
    { date: "2027-03-14", name: "21. Półmaraton Warszawski", city: "Warszawa", raceId: "race-warszawa-2027" },
    { date: "2027-03-20", name: "19. Półmaraton Ślężański", city: "Sobótka" },
    { date: "2027-04-11", name: "19. PKO Poznań Półmaraton", city: "Poznań", raceId: "race-poznan-2027" },
    { date: "2027-05-09", name: "14. PKO Białystok Półmaraton", city: "Białystok" },
    { date: "2027-06-12", name: "13. Nocny Półmaraton Wrocław", city: "Wrocław", raceId: "race-wroclaw-2027" },
    { date: "2027-06-13", name: "19. HUNTERS Grodziski Półmaraton „Słowaka”", city: "Grodzisk Wielkopolski" },
    { date: "2027-08-29", name: "48. PKO Półmaraton Szczecin", city: "Szczecin" },
    { date: "2027-09-19", name: "50. Gniezno Półmaraton Lechitów", city: "Gniezno" },
    { date: "2027-09-26", name: "14. PSG GARMIN Półmaraton Gdańsk", city: "Gdańsk", raceId: "race-gdansk-2027" },
    { date: "2027-10-17", name: "13. Cracovia Półmaraton Królewski", city: "Kraków", raceId: "race-krakow-2027" },
  ] as { date: string; name: string; city: string; raceId?: string }[],
};

export interface MbaSeed {
  date: string;
  start?: string;
  end?: string;
  subject: string;
  lecturer?: string;
  lecturerInfo?: string;
  project?: boolean;
  exam?: boolean;
  semester: 1 | 2 | 3;
  note?: string;
}

/**
 * Pełny harmonogram „MBA z EY Dąbrowa Górnicza online” (plik od Michała, 20.12.2026).
 * Zawiera też semestr I z 2026 r., żeby postęp studiów był kompletny.
 * Gdy dwa przedmioty mają w harmonogramie jeden wspólny blok godzin, tworzymy jedno wydarzenie
 * z oboma przedmiotami (bez zmyślania podziału godzin).
 */
export const MBA_SCHEDULE: MbaSeed[] = [
  { semester: 1, date: "2026-10-24", start: "08:30", end: "13:00", subject: "Spotkanie organizacyjne + Zarządzanie jakością i narzędzia doskonalenia organizacji z wykorzystaniem AI i nowoczesnych technologii", lecturer: "Prof. nadzw. dr hab. Marcin Lis, MBA", note: "Dwa punkty w jednym bloku 8:30–13:00 – harmonogram nie podaje podziału godzin." },
  { semester: 1, date: "2026-10-24", start: "13:15", end: "15:15", subject: "Wystąpienia publiczne", lecturer: "red. Małgorzata Świtała" },
  { semester: 1, date: "2026-10-25", start: "09:00", end: "15:30", subject: "Ekonomia menedżerska", lecturer: "Marek Zuber", lecturerInfo: "Ekonomista, analityk rynków finansowych, ekspert i doradca finansowy" },
  { semester: 1, date: "2026-11-21", start: "08:00", end: "14:35", subject: "Zarządzanie innowacjami", lecturer: "Patrycja Protasiewicz-Wróbel", lecturerInfo: "Prezes Instytutu Cyfrowej Transformacji Technologii; ekspertka Grupy Roboczej ds. AI przy Ministerstwie Cyfryzacji" },
  { semester: 1, date: "2026-11-22", start: "08:00", end: "14:35", subject: "Human Performance Improvement", lecturer: "dr Marta Czerwiec" },
  { semester: 1, date: "2026-11-28", start: "08:00", end: "14:35", subject: "Sprawozdania finansowe jako narzędzie komunikacji firmy z interesariuszami. Rachunkowość kreatywna", lecturer: "dr Paweł Modrzyński (EY)", lecturerInfo: "Trener EY Academy of Business" },
  { semester: 1, date: "2026-11-29", start: "08:00", end: "14:35", subject: "Analiza finansowa – wskaźniki. Zarządzanie kapitałem obrotowym i płynnością firmy", lecturer: "dr Paweł Modrzyński (EY)" },
  { semester: 1, date: "2026-12-05", start: "08:00", end: "16:15", subject: "Rachunkowość zarządcza, controlling i budżetowanie cz. 1", lecturer: "Tomasz Zdziarski", lecturerInfo: "Menedżer, konsultant FI/CO, controlling i finanse" },
  { semester: 1, date: "2026-12-06", start: "08:00", end: "12:50", subject: "Rachunkowość zarządcza, controlling i budżetowanie cz. 2", lecturer: "Tomasz Zdziarski" },
  { semester: 1, date: "2026-12-19", start: "08:00", end: "11:10", subject: "Zarządzanie strategiczne", lecturer: "dr Krzysztof Wrana" },
  { semester: 1, date: "2026-12-19", start: "11:20", end: "14:35", subject: "Analiza determinant otoczenia biznesowego", lecturer: "dr Krzysztof Wrana" },
  { semester: 1, date: "2027-01-16", start: "08:00", end: "14:35", subject: "Źródła finansowania firmy. Ocena projektów inwestycyjnych. Zarządzanie ryzykiem finansowym (cz. 1)", lecturer: "Michał Błeszyński (EY)", lecturerInfo: "FCCA, CIA, Manager, trener EY Academy of Business" },
  { semester: 1, date: "2027-01-17", start: "08:00", end: "14:35", subject: "Źródła finansowania firmy. Ocena projektów inwestycyjnych. Zarządzanie ryzykiem finansowym (cz. 2)", lecturer: "Michał Błeszyński (EY)" },
  { semester: 1, date: "2027-01-23", subject: "Egzamin zaliczający – semestr I", exam: true, note: "Harmonogram podaje „godziny poranne” – uzupełnij dokładną godzinę." },
  { semester: 2, date: "2027-01-24", start: "08:00", end: "11:10", subject: "Wdrażanie i monitorowanie wdrażania strategii", lecturer: "dr Mariusz Raczek" },
  { semester: 2, date: "2027-01-24", start: "11:20", end: "14:35", subject: "Pomoc publiczna dla przedsiębiorców", lecturer: "dr Mariusz Raczek" },
  { semester: 2, date: "2027-02-06", start: "08:45", end: "13:50", subject: "Public Relations, komunikacja w sytuacji kryzysowej", lecturer: "dr Krystian Dudek, prof. AWSB" },
  { semester: 2, date: "2027-02-06", start: "13:50", end: "17:10", subject: "Restrukturyzacja przedsiębiorstw", lecturer: "dr Mariusz Raczek" },
  { semester: 2, date: "2027-02-07", start: "08:00", end: "12:50", subject: "Zarządzanie projektami", lecturer: "dr Dariusz Wylon" },
  { semester: 2, date: "2027-02-27", start: "08:00", end: "14:35", subject: "Przywództwo (gr 1)", lecturer: "dr Edyta Nowak-Żółty" },
  { semester: 2, date: "2027-03-06", start: "08:00", end: "13:00", subject: "AI i nowoczesne technologie w zarządzaniu procesami w organizacji (gr 1)", lecturer: "Prof. nadzw. dr hab. Marcin Lis, MBA", project: true },
  { semester: 2, date: "2027-03-07", start: "08:00", end: "12:50", subject: "Psychologia zespołu pracowniczego (gr 1)", lecturer: "Adam Stolarzewicz", lecturerInfo: "Ekonomista behawioralny, Executive & Business Coach" },
  { semester: 2, date: "2027-03-07", start: "13:05", end: "17:55", subject: "Zarządzanie zmianą w organizacji (gr 1)", lecturer: "Adam Stolarzewicz" },
  { semester: 2, date: "2027-04-03", start: "08:00", end: "17:55", subject: "Analiza rynku, marketing. Psychologia klienta i zarządzanie relacjami z klientem (gr 1)", lecturer: "Michał Dziekoński", lecturerInfo: "Praktyk marketingu, certyfikowany trener CIM", project: true },
  { semester: 2, date: "2027-04-04", start: "08:00", end: "14:35", subject: "Strategie zarządzania marketingiem. Strategiczne zarządzanie sprzedażą i zespołami sprzedażowymi (gr 1)", lecturer: "Michał Dziekoński", project: true },
  { semester: 2, date: "2027-04-24", start: "08:00", end: "14:35", subject: "Zarządzanie ryzykiem", lecturer: "Katarzyna Włodarska (EY)", lecturerInfo: "FCCA, CIA, Senior Manager, trener EY Academy of Business" },
  { semester: 2, date: "2027-04-25", start: "08:00", end: "14:35", subject: "Strategie zarządzania zasobami ludzkimi", lecturer: "Robert Reinfuss" },
  { semester: 2, date: "2027-05-15", start: "08:00", end: "11:10", subject: "Oczekiwania rady nadzorczej wobec zarządzania ryzykiem i systemu kontroli wewnętrznej", lecturer: "mec. Piotr Łysko" },
  { semester: 2, date: "2027-05-15", start: "11:20", end: "14:35", subject: "Zasady działalności przedsiębiorców – odpowiedzialność członków zarządu", lecturer: "mec. Piotr Łysko" },
  { semester: 2, date: "2027-05-16", start: "08:00", end: "11:10", subject: "Psychologiczne aspekty przywództwa w świecie VUCA", lecturer: "dr Anna Syrek-Kosowska, prof. AWSB" },
  { semester: 2, date: "2027-05-16", start: "11:20", end: "14:35", subject: "Psychologia współpracy człowiek–AI", lecturer: "dr Anna Syrek-Kosowska, prof. AWSB" },
  { semester: 2, date: "2027-06-05", start: "08:00", end: "11:10", subject: "Styl coachingowy w zarządzaniu (gr 1)", lecturer: "dr Anna Syrek-Kosowska, prof. AWSB" },
  { semester: 2, date: "2027-06-13", subject: "Egzamin zaliczający – semestr II", exam: true, note: "Harmonogram podaje „godziny poranne” – uzupełnij dokładną godzinę." },
  { semester: 3, date: "2027-09-04", start: "08:00", end: "14:35", subject: "Zarządzanie rozwojem pracowników organizacji (gr 1)", lecturer: "Michał Szczypek", lecturerInfo: "Certyfikowany Trener Standardu HRD BP", project: true },
  { semester: 3, date: "2027-09-05", start: "08:00", end: "14:35", subject: "Zarządzanie operacyjne, biznesplan + Zarządzanie finansami w przedsiębiorstwie – case study", lecturer: "dr Adam Żabka", project: true, note: "Dwa przedmioty w jednym bloku 8:00–14:35 – harmonogram nie podaje podziału godzin." },
  { semester: 3, date: "2027-10-02", start: "08:00", end: "14:35", subject: "Prawo cywilne", lecturer: "mec. Tomasz Sadowski" },
  { semester: 3, date: "2027-10-09", start: "08:00", end: "14:35", subject: "Prawo handlowe", lecturer: "mec. Tomasz Sadowski" },
  { semester: 3, date: "2027-11-07", subject: "Egzamin zaliczający – semestr III", exam: true, note: "Harmonogram podaje „godziny poranne” – uzupełnij dokładną godzinę." },
];

/** Pozycje MBA bez daty – widoczne w zakładce MBA jako „do uzupełnienia”, nie w kalendarzu. */
export const MBA_UNDATED = [
  { title: "Wizyta studyjna online – Maspex", when: "październik 2027", hours: "9:00–15:30", lecturer: "Dyr. Dariusz Smaza", note: "Harmonogram podaje tylko miesiąc. Dodaj datę, gdy uczelnia ją potwierdzi." },
];

export const DEFAULT_GOALS = (year: number): Goal[] => [
  { id: `g-korona-${year}`, title: "Zdobyć Koronę Półmaratonów Polskich", period: "rok", year, metric: "korona_finished", target: 5, manualValue: 0, unit: "startów", milestones: [
    { id: "m1", title: "Zapisy na Wrocław (1.01, 12:00)", done: false, due: "2027-01-01" },
    { id: "m2", title: "Zapisy na Kraków", done: false },
    { id: "m3", title: "Rejestracja w Koronie (do 15.11.2027)", done: false, due: "2027-11-15" },
  ] },
  { id: `g-sub130-${year}`, title: "Półmaraton poniżej 1:30:00", period: "rok", year, metric: "manual", target: 1, manualValue: 0, unit: "", milestones: [] },
  { id: `g-km-${year}`, title: "Roczny kilometraż", period: "rok", year, metric: "yearly_km", target: DEFAULT_TRAINING.yearlyGoalKm, manualValue: 0, unit: "km", milestones: [] },
  { id: `g-trainings-${year}`, title: "Regularne treningi", period: "rok", year, metric: "trainings_done", target: 150, manualValue: 0, unit: "treningów", milestones: [] },
  { id: `g-exams-${year}`, title: "Zdać wszystkie egzaminy MBA", period: "rok", year, metric: "mba_exams", target: 3, manualValue: 0, unit: "egzaminów", milestones: [] },
  { id: `g-balance-${year}`, title: "Równowaga praca – sport – rodzina", period: "rok", year, metric: "manual", target: 52, manualValue: 0, unit: "tygodni z czasem dla rodziny", milestones: [] },
];

export function emptyData(): AppData {
  return {
    version: 1,
    categories: DEFAULT_CATEGORIES,
    events: [],
    races: [],
    tasks: [],
    goals: [],
    workSchedule: DEFAULT_WORK,
    trainingPlan: DEFAULT_TRAINING,
    settings: {
      userName: "Michał",
      theme: "system",
      activeYear: 2027,
      seededYears: [],
      maxDailyHours: 12,
      mbaLinks: [],
      mbaNotes: "",
      dismissedInsights: [],
    },
  };
}
