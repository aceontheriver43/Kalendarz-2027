// Model danych MY LIFE. Ten sam kształt jest używany lokalnie i w bazie Supabase (Etap 2).

export type CategoryId = string;

export interface Category {
  id: CategoryId;
  name: string;
  color: string; // hex
  system?: boolean; // kategorie wbudowane (można zmieniać nazwę i kolor, nie można usunąć)
  visible: boolean;
}

export type EventStatus = "zaplanowany" | "wykonany" | "pominiety" | "przelozony" | "anulowany";
export type Priority = "niski" | "sredni" | "wysoki";

export type TrainingType =
  | "spokojne"
  | "dlugie"
  | "interwaly"
  | "progowy"
  | "tempo"
  | "regeneracyjny"
  | "zawody";

export type WorkMode = "biuro" | "zdalnie" | "delegacja" | "spotkanie";

export interface TrainingData {
  type: TrainingType;
  plannedKm: number;
  actualKm?: number;
  durationMin?: number;
  avgPace?: string; // np. "4:55"
  avgHr?: number;
  feeling?: number; // 1-5
  fatigue?: number; // 1-5
  /** Początek biegu z zaimportowanego pliku (ISO UTC) – chroni przed ponownym importem. */
  importedStart?: string;
}

export interface MbaData {
  subject: string;
  lecturer?: string;
  lecturerInfo?: string;
  semester?: number;
  project?: boolean;
  completed?: boolean;
  isExam?: boolean;
  grade?: string;
}

/** Źródło wydarzenia: z którego generatora/serii pochodzi. */
export type SeriesKind = "work" | "training" | "holiday" | "leave" | "mba" | "race" | "custom";

export interface CalEvent {
  id: string;
  title: string;
  categoryId: CategoryId;
  /** Dla zwykłych: ISO UTC (np. 2027-03-14T08:00:00.000Z). Dla całodniowych: YYYY-MM-DD. */
  start: string;
  /** Dla całodniowych: data końca WYŁĄCZNIE (dzień po ostatnim dniu). */
  end: string;
  allDay?: boolean;
  location?: string;
  description?: string;
  notes?: string;
  url?: string;
  color?: string; // nadpisuje kolor kategorii
  priority?: Priority;
  reminderMin?: number | null; // minuty przed
  status: EventStatus;
  /** Wydarzenia z tą samą serią edytuje się razem ("cała seria"). */
  seriesId?: string;
  seriesKind?: SeriesKind;
  /** Instancja serii zmieniona ręcznie – regeneracja serii jej nie nadpisze. */
  detached?: boolean;
  /** Dane niepotwierdzone – wymagają weryfikacji/uzupełnienia. */
  needsVerification?: boolean;
  verificationNote?: string;
  training?: TrainingData;
  mba?: MbaData;
  workMode?: WorkMode;
  raceId?: string;
  taskId?: string;
  /** Pola synchronizacji Google (Etap 2). */
  google?: {
    calendarId: string;
    eventId: string;
    etag?: string;
    /** Znacznik `updated` z Google przy ostatniej synchronizacji. */
    updated?: string;
    /** Lokalny updatedAt w chwili ostatniej synchronizacji (wykrywanie zmian lokalnych). */
    syncedAt?: string;
    /** Wydarzenie z kalendarza tylko do odczytu (np. prywatny kalendarz Google). */
    readOnly?: boolean;
    recurringEventId?: string;
  };
  updatedAt: string;
}

export type RaceStatus =
  | "planowany"
  | "oczekuje_zapisy"
  | "oczekuje_losowanie"
  | "zapisany"
  | "oplacony"
  | "ukonczony"
  | "zrezygnowalem";

export interface Race {
  id: string;
  name: string;
  date: string | null; // YYYY-MM-DD, null = nieznana
  startTime?: string | null; // HH:mm lokalnie
  location: string;
  distanceKm: number | null; // null = zmienny dystans
  status: RaceStatus;
  registrationOpens?: string | null; // ISO UTC
  fee?: string;
  registrationUrl?: string;
  officialUrl?: string;
  targetTime?: string;
  resultTime?: string;
  isPb?: boolean;
  accommodation?: string;
  transport?: string;
  extraCosts?: string;
  notes?: string;
  series?: string; // np. "Korona Półmaratonów Polskich", "SuperHalfs"
  needsVerification?: boolean;
  verificationNote?: string;
  sources?: string[];
}

export interface TrainingSlot {
  weekday: number; // 1=pon ... 7=niedz (ISO)
  start: string; // HH:mm
  end: string;
  km: number;
  type: TrainingType;
}

export interface TrainingPlan {
  enabled: boolean;
  slots: TrainingSlot[];
  weeklyGoalKm: number;
  yearlyGoalKm: number;
  goalHalfTime: string; // "1:29:59"
}

export interface WorkSchedule {
  enabled: boolean;
  weekdays: number[]; // ISO
  start: string;
  end: string;
  remoteWeekdays: number[];
  /** Dni (YYYY-MM-DD), w których blok pracy został usunięty (urlop, wyłączenie). */
  skipDates: string[];
}

export interface Subtask { id: string; title: string; done: boolean }

export type TaskStatus = "do_zrobienia" | "w_toku" | "zrobione";

export interface Task {
  id: string;
  title: string;
  categoryId: CategoryId;
  due?: string | null; // YYYY-MM-DD
  priority: Priority;
  status: TaskStatus;
  subtasks: Subtask[];
  reminder?: string | null;
  eventId?: string | null;
  estimateMin?: number;
  createdAt: string;
}

export type GoalPeriod = "rok" | "kwartal" | "miesiac";
export type GoalMetric = "manual" | "korona_finished" | "yearly_km" | "trainings_done" | "mba_exams" | "mba_classes";

export interface Milestone { id: string; title: string; done: boolean; due?: string | null }

export interface Goal {
  id: string;
  title: string;
  period: GoalPeriod;
  year: number;
  quarter?: number;
  month?: number;
  metric: GoalMetric;
  target: number;
  manualValue: number;
  unit?: string;
  milestones: Milestone[];
  notes?: string;
}

export interface MbaLink { id: string; title: string; url: string }

export interface Settings {
  userName: string;
  theme: "light" | "dark" | "system";
  activeYear: number;
  seededYears: number[];
  maxDailyHours: number;
  mbaLinks: MbaLink[];
  mbaNotes: string;
  dismissedInsights: string[];
}

export interface AppData {
  version: number;
  categories: Category[];
  events: CalEvent[];
  races: Race[];
  tasks: Task[];
  goals: Goal[];
  workSchedule: WorkSchedule;
  trainingPlan: TrainingPlan;
  settings: Settings;
  /** Usunięte lokalnie wydarzenia, które trzeba usunąć w Google przy najbliższej synchronizacji. */
  googleDeletes?: { calendarId: string; eventId: string }[];
}
