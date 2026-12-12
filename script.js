// Semester 04 — personal field journal
// The page, data, storage, and future integrations are kept in separate sections.

const STORAGE_KEY = "semester4Journal.v1";
const LEGACY_STORAGE_KEY = "semester4Data";
const DATA_VERSION = 2;
const SEMESTER_START = "2026-12-25";
const GOALS = { dsa: 300, openSource: 10, codeforcesContests: 30, codechefContests: 20 };
const OUTPUT_FIELDS = ["dsa", "openSource", "codeforces", "codechef", "events"];
const CHECKIN_FIELDS = ["dsa", "openSource", "codeforces", "codechef", "college", "event"];
const REFLECTION_FIELDS = ["win", "challenge", "priority"];

// Original field notes: deterministic by local calendar date, with no network request.
const QUOTES = [
  { text: "Make the kind of work you would be proud to find in the world.", author: "A field note" },
  { text: "The future is built in the hours nobody applauds.", author: "A field note" },
  { text: "Start where you are. Stay long enough to get good.", author: "A field note" },
  { text: "Let curiosity take you further than confidence can.", author: "A field note" },
  { text: "Small promises kept become a life you can trust.", author: "A field note" },
  { text: "Be useful. Be teachable. Keep making the next thing.", author: "A field note" },
  { text: "You don't need the whole map to take the next honest step.", author: "A field note" },
  { text: "A hard problem is an invitation to become more capable.", author: "A field note" },
  { text: "Build with people. Leave the room better than you found it.", author: "A field note" },
  { text: "A meaningful future is made of ordinary days used well.", author: "A field note" },
  { text: "Keep your standards high and your willingness to begin higher.", author: "A field note" },
  { text: "The work gets clearer when you give it your attention.", author: "A field note" }
];

// Replace these example URLs with real profiles when ready.
const PROFILES = [
  { name: "GitHub", icon: "GH", url: "https://github.com/your-username" },
  { name: "LinkedIn", icon: "in", url: "https://www.linkedin.com/in/your-username" },
  { name: "LeetCode", icon: "LC", url: "https://leetcode.com/your-username" },
  { name: "Codeforces", icon: "CF", url: "https://codeforces.com/profile/your-username" },
  { name: "CodeChef", icon: "CC", url: "https://www.codechef.com/users/your-username" },
  { name: "Kaggle", icon: "K", url: "https://www.kaggle.com/your-username" },
  { name: "Portfolio", icon: "↗", url: "https://your-portfolio.example" },
  { name: "Email", icon: "@", url: "mailto:hello@example.com" }
];

// External platform data stays empty until real integrations are connected.
const integrations = {
  github: { connected: false, data: null },
  leetcode: { connected: false, data: null },
  codeforces: { connected: false, data: null },
  codechef: { connected: false, data: null }
};

// ----- Date utilities -----
function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isValidDateKey(key) {
  if (typeof key !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const [year, month, day] = key.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function dateFromKey(key) {
  if (!isValidDateKey(key)) return null;
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

// UTC ordinals make calendar-day gaps safe across daylight-saving changes.
function calendarOrdinal(key) {
  if (!isValidDateKey(key)) return null;
  const [year, month, day] = key.split("-").map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
}

function shiftDateKey(key, days) {
  const ordinal = calendarOrdinal(key);
  if (ordinal === null) return null;
  const shifted = new Date((ordinal + days) * 86400000);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}-${String(shifted.getUTCDate()).padStart(2, "0")}`;
}

function formatDate(key, options = { month: "short", day: "numeric", year: "numeric" }) {
  const date = dateFromKey(key);
  return date ? date.toLocaleDateString(undefined, options) : "Date to be added";
}

const dateUtils = { localDateKey, isValidDateKey, dateFromKey, calendarOrdinal, shiftDateKey, formatDate };

// ----- Storage and data model -----
function emptyLegacyTotals() {
  return { dsa: 0, openSource: 0, codeforces: 0, codechef: 0, events: 0 };
}

function emptyState() {
  return {
    version: DATA_VERSION,
    days: {},
    events: [],
    // Old aggregate totals have no dates, so preserve them separately and never use them for streaks.
    legacyTotals: emptyLegacyTotals(),
    integrations: { github: null, leetcode: null, codeforces: null, codechef: null }
  };
}

function safeNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : 0;
}

function normalizeDailyRecord(dateKey, record = {}) {
  const oldCheckins = Array.isArray(record.checkins) ? record.checkins : [];
  const oldActivity = record.activity || {};
  const oldReflection = record.reflection || {};
  const oldOutput = record.output || {};

  return {
    date: dateKey,
    activity: Object.fromEntries(CHECKIN_FIELDS.map((name) => [name, oldActivity[name] === true || oldCheckins.includes(name)])),
    output: Object.fromEntries(OUTPUT_FIELDS.map((name) => [name, safeNumber(oldOutput[name])])),
    reflection: Object.fromEntries(REFLECTION_FIELDS.map((name) => [name, String(oldReflection[name] || "").trim()])),
    integrations: record.integrations && typeof record.integrations === "object" ? record.integrations : {},
    createdAt: record.createdAt || record.updatedAt || null,
    updatedAt: record.updatedAt || null
  };
}

function normalizeState(parsed) {
  const normalized = emptyState();
  normalized.version = DATA_VERSION;
  normalized.events = Array.isArray(parsed.events) ? parsed.events.filter((event) => event && typeof event === "object").map((event) => ({
    ...event, id: String(event.id || makeId()), name: String(event.name || ""), category: event.category || event.type || "Other",
    startDate: event.startDate || event.date || "", endDate: event.endDate || "", status: event.status || "Interested",
    organiser: event.organiser || "", locationType: event.locationType || "", location: event.location || "", url: event.url || "", description: event.description || "",
    teamMembers: event.teamMembers || "", networking: event.networking || event.people || "", technologies: event.technologies || "", projectName: event.projectName || event.project || "", projectDescription: event.projectDescription || "", projectUrl: event.projectUrl || "", outcome: event.outcome || "", achievements: event.achievements || "", reflection: event.reflection || event.notes || ""
  })) : [];
  normalized.integrations = { ...normalized.integrations, ...(parsed.integrations || {}) };
  normalized.legacyTotals = Object.fromEntries(
    Object.keys(normalized.legacyTotals).map((name) => [name, safeNumber(parsed.legacyTotals?.[name])])
  );

  if (parsed.days && typeof parsed.days === "object" && !Array.isArray(parsed.days)) {
    Object.entries(parsed.days).forEach(([dateKey, record]) => {
      if (isValidDateKey(dateKey) && record && typeof record === "object") {
        normalized.days[dateKey] = normalizeDailyRecord(dateKey, record);
      }
    });
  }
  return normalized;
}

// This is the only module that reads/writes localStorage.
const journalStorage = {
  load() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return normalizeState(JSON.parse(saved));

      const previousVersion = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (previousVersion) {
        const old = JSON.parse(previousVersion);
        const migrated = emptyState();
        migrated.legacyTotals = Object.fromEntries(
          Object.keys(migrated.legacyTotals).map((name) => [name, safeNumber(old[name])])
        );
        return migrated;
      }
    } catch (error) {
      console.warn("Could not read the saved journal. Existing storage is left untouched.", error);
    }
    return emptyState();
  },

  save(nextState) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
      return true;
    } catch (error) {
      console.error("Could not save the journal in this browser.", error);
      return false;
    }
  }
};

let state = journalStorage.load();

function getStateSnapshot() {
  return JSON.parse(JSON.stringify(state));
}

// ----- Daily record management -----
function getDailyRecord(dateKey = localDateKey()) {
  return state.days[dateKey] || null;
}

function normalizeCheckins(checkins = {}) {
  const checkedValues = Array.isArray(checkins) ? checkins : null;
  return Object.fromEntries(CHECKIN_FIELDS.map((name) => [
    name,
    checkedValues ? checkedValues.includes(name) : checkins[name] === true
  ]));
}

function saveDailyRecord(dateKey, values) {
  if (!isValidDateKey(dateKey)) throw new Error(`Invalid daily record date: ${dateKey}`);
  const previous = state.days[dateKey];
  const timestamp = new Date().toISOString();
  const record = {
    date: dateKey,
    activity: normalizeCheckins(values.checkins),
    output: Object.fromEntries(OUTPUT_FIELDS.map((name) => [name, safeNumber(values.output?.[name])])),
    reflection: Object.fromEntries(REFLECTION_FIELDS.map((name) => [name, String(values.reflection?.[name] || "").trim()])),
    // Reserved for verified API values; manual entries remain the source for this version.
    integrations: previous?.integrations || {},
    createdAt: previous?.createdAt || timestamp,
    updatedAt: timestamp
  };

  const nextState = {
    ...state,
    version: DATA_VERSION,
    days: { ...state.days, [dateKey]: record }
  };
  if (!journalStorage.save(nextState)) return false;
  state = nextState;
  return true;
}

function restoreDailyForm(form, record = getDailyRecord()) {
  if (!form) return;
  const normalized = record ? normalizeDailyRecord(record.date, record) : null;
  form.querySelectorAll("[name='checkins']").forEach((checkbox) => {
    checkbox.checked = normalized ? normalized.activity[checkbox.value] === true : false;
  });
  OUTPUT_FIELDS.forEach((name) => {
    const field = form.elements.namedItem(name);
    if (field) field.value = normalized ? normalized.output[name] : "";
  });
  REFLECTION_FIELDS.forEach((name) => {
    const field = form.elements.namedItem(name);
    if (field) field.value = normalized ? normalized.reflection[name] : "";
  });
}

// ----- Statistics and streak -----
function hasActivity(record) {
  if (!record) return false;
  const normalized = normalizeDailyRecord(record.date || "2000-01-01", record);
  const hasCheckin = CHECKIN_FIELDS.some((name) => normalized.activity[name]);
  const hasOutput = OUTPUT_FIELDS.some((name) => normalized.output[name] > 0);
  const hasReflection = REFLECTION_FIELDS.some((name) => normalized.reflection[name].length > 0);
  return hasCheckin || hasOutput || hasReflection;
}

function getCurrentStreak(referenceDateKey = localDateKey()) {
  if (!isValidDateKey(referenceDateKey)) return 0;

  // If today is still inactive, retain yesterday's unbroken streak for the rest of today.
  const firstDate = hasActivity(state.days[referenceDateKey]) ? referenceDateKey : shiftDateKey(referenceDateKey, -1);
  let streak = 0;
  let cursor = firstDate;
  while (cursor && hasActivity(state.days[cursor])) {
    streak += 1;
    cursor = shiftDateKey(cursor, -1);
  }
  return streak;
}

function getManualDailyRecords() {
  return Object.entries(state.days)
    .filter(([dateKey]) => isValidDateKey(dateKey))
    .map(([dateKey, record]) => ({ dateKey, record: normalizeDailyRecord(dateKey, record) }));
}

function createPeriodTotals() {
  return { dsa: 0, openSource: 0, codeforces: 0, codechef: 0, events: 0, activeDays: 0 };
}

function getWeekStart(dateKey) {
  const date = dateFromKey(dateKey);
  const daysSinceMonday = (date.getDay() + 6) % 7;
  return shiftDateKey(dateKey, -daysSinceMonday);
}

function countDatedEvents(startDate, endDate) {
  return state.events.filter((event) =>
    isValidDateKey(event.date) && event.date >= startDate && event.date <= endDate
  ).length;
}

const EVENT_CATEGORIES = ["Hackathon", "Ideathon", "GDG", "Meetup", "Workshop", "Conference", "Other"];
const EVENT_STATUSES = ["Interested", "Registered", "Participated", "Not Attended"];
const EVENT_OUTCOMES = ["Participated", "Shortlisted", "Finalist", "Winner", "Runner-up", "Other"];
function validateEvent(input) {
  if (!input || !String(input.name || "").trim()) throw new Error("Event name is required.");
  if (!EVENT_CATEGORIES.includes(input.category)) throw new Error("Choose a valid event category.");
  if (!EVENT_STATUSES.includes(input.status)) throw new Error("Choose a valid registration status.");
  if (!isValidDateKey(input.startDate)) throw new Error("Enter a valid start date.");
  if (input.endDate && (!isValidDateKey(input.endDate) || input.endDate < input.startDate)) throw new Error("End date must be valid and on or after the start date.");
  return { ...input, name: String(input.name).trim(), organiser: String(input.organiser || "").trim(), location: String(input.location || "").trim(), description: String(input.description || "").trim() };
}
function addEvent(input) {
  const item = { ...validateEvent(input), id: input.id || makeId(), createdAt: input.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
  const nextState = { ...state, events: [...state.events, item] };
  if (!journalStorage.save(nextState)) return false;
  state = nextState; return item.id;
}
function updateEvent(id, changes) {
  const index = state.events.findIndex((event) => event.id === id);
  if (index < 0) return false;
  const item = { ...state.events[index], ...validateEvent({ ...state.events[index], ...changes }), id, updatedAt: new Date().toISOString() };
  const events = [...state.events]; events[index] = item;
  const nextState = { ...state, events }; if (!journalStorage.save(nextState)) return false; state = nextState; return true;
}
function deleteEvent(id) {
  const nextState = { ...state, events: state.events.filter((event) => event.id !== id) };
  if (nextState.events.length === state.events.length || !journalStorage.save(nextState)) return false;
  state = nextState; return true;
}
function getEventHistory({ category = "", status = "", sort = "asc", referenceDate = localDateKey() } = {}) {
  return state.events.filter((event) => (!category || event.category === category) && (!status || event.status === status))
    .slice().sort((a, b) => (a.startDate || "").localeCompare(b.startDate || "") * (sort === "desc" ? -1 : 1))
    .map((event) => ({ ...event, period: (event.endDate || event.startDate) < referenceDate ? "past" : "upcoming" }));
}
function getEventStatistics(referenceDate = localDateKey()) {
  const events = state.events, attended = events.filter((event) => event.status === "Participated");
  return { total: events.length, attended: attended.length, upcoming: events.filter((event) => (event.endDate || event.startDate) >= referenceDate && event.status !== "Not Attended").length,
    hackathons: attended.filter((event) => event.category === "Hackathon").length, projects: events.filter((event) => String(event.projectName || event.project || "").trim()).length,
    wins: events.filter((event) => ["Winner", "Runner-up"].includes(event.outcome) || String(event.achievements || "").trim()).length };
}

// Receives manual daily records as input; verified external data can be added as another source later.
function calculateStatistics(manualRecords, referenceDateKey = localDateKey()) {
  const totals = { ...state.legacyTotals };
  const weekly = createPeriodTotals();
  const monthly = createPeriodTotals();
  const weekStart = getWeekStart(referenceDateKey);
  const monthStart = `${referenceDateKey.slice(0, 7)}-01`;
  let loggedEvents = 0;
  let activeDays = 0;
  const recentDays = [];
  const eventsByDate = new Map();
  state.events.forEach((event) => {
    if (isValidDateKey(event.date)) eventsByDate.set(event.date, (eventsByDate.get(event.date) || 0) + 1);
  });

  manualRecords.forEach(({ dateKey, record }) => {
    const output = record.output;
    OUTPUT_FIELDS.forEach((name) => {
      totals[name] += output[name];
    });
    loggedEvents += output.events;

    const inWeek = dateKey >= weekStart && dateKey <= referenceDateKey;
    const inMonth = dateKey >= monthStart && dateKey <= referenceDateKey;
    const active = hasActivity(record);
    if (active) activeDays += 1;
    recentDays.push({
      date: dateKey,
      output: { ...output, events: Math.max(output.events, eventsByDate.get(dateKey) || 0) },
      active
    });

    if (inWeek) {
      ["dsa", "openSource", "codeforces", "codechef", "events"].forEach((name) => {
        weekly[name] += output[name];
      });
      if (active) weekly.activeDays += 1;
    }
    if (inMonth) {
      ["dsa", "openSource", "codeforces", "codechef", "events"].forEach((name) => {
        monthly[name] += output[name];
      });
      if (active) monthly.activeDays += 1;
    }
  });

  // A dated event note and a daily event count can describe the same event. Count once.
  const datedEvents = state.events.filter((event) => isValidDateKey(event.date) && event.date <= referenceDateKey).length;
  totals.events = Math.max(totals.events, state.legacyTotals.events + datedEvents);
  weekly.events = Math.max(weekly.events, countDatedEvents(weekStart, referenceDateKey));
  monthly.events = Math.max(monthly.events, countDatedEvents(monthStart, referenceDateKey));

  recentDays.sort((a, b) => b.date.localeCompare(a.date));

  return {
    totals,
    weekly,
    monthly,
    currentStreak: getCurrentStreak(referenceDateKey),
    activeDays,
    recentDays,
    dateRanges: { weekStart, endDate: referenceDateKey, monthStart },
    goalProgress: {
      dsa: { current: totals.dsa, target: GOALS.dsa, percentage: Math.min((totals.dsa / GOALS.dsa) * 100, 100) },
      openSource: { current: totals.openSource, target: GOALS.openSource, percentage: Math.min((totals.openSource / GOALS.openSource) * 100, 100) },
      codeforcesContests: { current: null, target: GOALS.codeforcesContests, percentage: null },
      codechefContests: { current: null, target: GOALS.codechefContests, percentage: null }
    }
  };
}

function getStatistics(referenceDateKey = localDateKey()) {
  return calculateStatistics(getManualDailyRecords(), referenceDateKey);
}

function getSemesterDay(date = new Date()) {
  const todayKey = localDateKey(date);
  const daysApart = calendarOrdinal(todayKey) - calendarOrdinal("2026-12-25");
  return Math.max(daysApart + 1, 1);
}

// ----- UI rendering -----
function setText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

function chooseDailyQuote(date = new Date()) {
  const dayNumber = calendarOrdinal(localDateKey(date));
  return QUOTES[((dayNumber % QUOTES.length) + QUOTES.length) % QUOTES.length];
}

function renderQuote() {
  const quote = chooseDailyQuote();
  setText("daily-quote", `“${quote.text}”`);
  setText("quote-author", `— ${quote.author}`);
}

function renderDates() {
  const now = new Date();
  setText("hero-date", now.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }).toUpperCase());
  setText("today-label", `TODAY / ${formatDate(localDateKey(), { weekday: "long", month: "long", day: "numeric" })}`);
  setText("day-counter", String(getSemesterDay()).padStart(2, "0"));
}

function renderMetrics() {
  const statistics = getStatistics();
  setText("streak-count", statistics.currentStreak);
  setText("dsa-total", statistics.totals.dsa);
  setText("oss-total", statistics.totals.openSource);
  setText("cf-total", statistics.totals.codeforces);
  setText("cc-total", statistics.totals.codechef);
  setText("event-total", statistics.totals.events);
  setMeter("dsa-meter", statistics.totals.dsa, GOALS.dsa);
  setMeter("oss-meter", statistics.totals.openSource, GOALS.openSource);
  renderAnalytics(statistics);
}

function setMeter(id, current, target) {
  const meter = document.getElementById(id);
  if (meter) meter.style.width = `${Math.min((current / target) * 100, 100)}%`;
}

function addStatistic(container, label, value) {
  const term = document.createElement("dt");
  term.textContent = label;
  const description = document.createElement("dd");
  description.textContent = value;
  container.append(term, description);
}

function renderPeriodStatistics(id, statistics, includeStreak = false, currentStreak = 0) {
  const container = document.getElementById(id);
  if (!container) return;
  container.replaceChildren();
  addStatistic(container, "DSA problems", statistics.dsa);
  addStatistic(container, "Open Source contributions", statistics.openSource);
  addStatistic(container, "Codeforces problems", statistics.codeforces);
  addStatistic(container, "CodeChef problems", statistics.codechef);
  addStatistic(container, "Events", statistics.events);
  addStatistic(container, "Active days", statistics.activeDays);
  if (includeStreak) addStatistic(container, "Current streak", `${currentStreak} days`);
}

function renderGoalProgress(goalProgress) {
  const container = document.getElementById("goal-progress-list");
  if (!container) return;
  container.replaceChildren();

  const goals = [
    { key: "dsa", label: "DSA problems", unit: "problems" },
    { key: "openSource", label: "Open Source contributions", unit: "contributions" },
    { key: "codeforcesContests", label: "Codeforces contests", unit: "contests" },
    { key: "codechefContests", label: "CodeChef contests", unit: "contests" }
  ];

  goals.forEach(({ key, label, unit }) => {
    const progress = goalProgress[key];
    const item = document.createElement("article");
    item.className = "goal-progress-item";
    const header = document.createElement("div");
    header.className = "goal-progress-header";
    const name = document.createElement("span");
    name.textContent = label;
    const value = document.createElement("strong");
    value.textContent = progress.current === null
      ? `— / ${progress.target} ${unit}`
      : `${progress.current} / ${progress.target}`;
    header.append(name, value);
    item.append(header);

    if (progress.percentage === null) {
      const note = document.createElement("p");
      note.className = "goal-untracked";
      note.textContent = "Contest counts are not recorded yet.";
      item.append(note);
    } else {
      const track = document.createElement("div");
      track.className = "goal-progress-track";
      track.setAttribute("role", "progressbar");
      track.setAttribute("aria-label", label);
      track.setAttribute("aria-valuemin", "0");
      track.setAttribute("aria-valuemax", String(progress.target));
      track.setAttribute("aria-valuenow", String(Math.min(progress.current, progress.target)));
      const fill = document.createElement("span");
      fill.style.width = `${progress.percentage}%`;
      track.append(fill);
      const percent = document.createElement("span");
      percent.className = "goal-progress-percent";
      percent.textContent = `${Math.round(progress.percentage)}%`;
      item.append(track, percent);
    }
    container.append(item);
  });
}

function renderActivityHistory(days) {
  const container = document.getElementById("activity-history-list");
  if (!container) return;
  container.replaceChildren();

  if (!days.length) {
    const empty = document.createElement("li");
    empty.className = "history-empty";
    empty.textContent = "Your saved daily entries will appear here.";
    container.append(empty);
    return;
  }

  days.forEach((day) => {
    const row = document.createElement("li");
    row.className = "history-row";
    const date = document.createElement("time");
    date.dateTime = day.date;
    date.textContent = formatDate(day.date, { weekday: "short", month: "short", day: "numeric" });
    row.append(date);

    const values = document.createElement("div");
    values.className = "history-values";
    [
      ["DSA", day.output.dsa],
      ["OSS", day.output.openSource],
      ["CF", day.output.codeforces],
      ["CC", day.output.codechef],
      ["EVENTS", day.output.events]
    ].forEach(([label, count]) => {
      const value = document.createElement("span");
      value.textContent = `${label} ${count}`;
      values.append(value);
    });
    row.append(values);

    const status = document.createElement("span");
    status.className = `activity-status ${day.active ? "is-active" : "is-inactive"}`;
    status.textContent = day.active ? "ACTIVE" : "INACTIVE";
    row.append(status);
    container.append(row);
  });
}

function renderAnalytics(statistics) {
  renderPeriodStatistics("weekly-statistics", statistics.weekly, true, statistics.currentStreak);
  renderPeriodStatistics("monthly-statistics", statistics.monthly);
  renderGoalProgress(statistics.goalProgress);
  renderActivityHistory(statistics.recentDays);
  setText("week-range", `${formatDate(statistics.dateRanges.weekStart, { month: "short", day: "numeric" })} — ${formatDate(statistics.dateRanges.endDate, { month: "short", day: "numeric" })}`);
  setText("month-range", formatDate(statistics.dateRanges.monthStart, { month: "long", year: "numeric" }));
}

function renderDailyForm() {
  restoreDailyForm(document.getElementById("daily-form"));
}

function appendText(parent, tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
}

function renderEventGroup(container, title, events) {
  appendText(container, "h3", "event-group-heading", title);
  events.forEach((event) => {
    const article = document.createElement("article");
    article.className = "event-item";
    const date = appendText(article, "time", "event-date", formatDate(event.date, { month: "short", day: "numeric", year: "numeric" }));
    date.dateTime = event.date || "";
    const content = document.createElement("div");
    content.className = "event-content";
    appendText(content, "h4", "", event.name);
    const details = [event.type, event.location].filter(Boolean).join(" · ");
    if (details) appendText(content, "div", "event-meta", details);
    const notes = [event.project && `Project: ${event.project}`, event.people && `Met: ${event.people}`, event.notes].filter(Boolean).join(" — ");
    if (notes) appendText(content, "p", "", notes);
    const remove = appendText(content, "button", "event-delete", "REMOVE EVENT");
    remove.type = "button";
    remove.setAttribute("aria-label", `Remove ${event.name}`);
    remove.addEventListener("click", () => removeEvent(event.id));
    article.append(content);
    container.append(article);
  });
}

function renderEvents() {
  const container = document.getElementById("event-list");
  if (!container) return;
  container.replaceChildren();
  const today = localDateKey();
  const sorted = getEventHistory({ category: document.getElementById("filter-category")?.value || "", status: document.getElementById("filter-status")?.value || "", sort: document.getElementById("filter-sort")?.value || "asc" });
  if (!sorted.length) {
    appendText(container, "p", "empty-events", "Your next good story starts here. Add an event to keep a note of it.");
    return;
  }
  sorted.forEach((event) => {
    const article = document.createElement("article"); article.className = "event-item";
    const date = appendText(article,"time","event-date",formatDate(event.startDate,{month:"short",day:"numeric",year:"numeric"})); date.dateTime=event.startDate;
    const body=document.createElement("div"); body.className="event-content"; appendText(body,"h4","",event.name);
    appendText(body,"div","event-meta",[event.period.toUpperCase(),event.category,event.status,event.organiser,event.location].filter(Boolean).join(" · "));
    const more=document.createElement("details"); appendText(more,"summary","","VIEW FIELD NOTES");
    [event.description,event.teamMembers,event.networking,event.technologies,event.projectName,event.projectDescription,event.outcome,event.achievements,event.reflection].filter(Boolean).forEach((v)=>appendText(more,"p","",v)); body.append(more);
    const edit=appendText(body,"button","event-delete","EDIT"); edit.type="button"; edit.addEventListener("click",()=>populateEventForm(event));
    const remove=appendText(body,"button","event-delete","DELETE"); remove.type="button"; remove.addEventListener("click",()=>{if(globalThis.confirm?.(`Delete “${event.name}”?`)) {deleteEvent(event.id);renderEvents();renderEventMetrics();}});
    article.append(body);container.append(article);
  });
}
function populateEventForm(item) { const form=document.getElementById("event-form"); if(!form)return; Object.entries(item).forEach(([key,value])=>{const field=form.elements.namedItem(key);if(field)field.value=value||"";}); form.dataset.editId=item.id; setText("event-form-title","EDIT EVENT"); form.scrollIntoView({behavior:"smooth",block:"center"}); }
function renderEventMetrics(){ const stats=getEventStatistics(); Object.entries({"run-total":stats.total,"run-attended":stats.attended,"run-upcoming":stats.upcoming,"run-hackathons":stats.hackathons,"run-projects":stats.projects,"run-wins":stats.wins}).forEach(([id,value])=>setText(id,value)); }

function renderProfiles() {
  const container = document.getElementById("social-links");
  if (!container) return;
  PROFILES.forEach((profile) => {
    const link = document.createElement("a");
    link.className = "social-link";
    link.href = profile.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.setAttribute("aria-label", `${profile.name} profile placeholder; replace URL in script.js`);
    link.title = "Replace this placeholder URL in script.js";
    appendText(link, "span", "", profile.name);
    appendText(link, "span", "social-icon", profile.icon);
    container.append(link);
  });
}

// ----- Form actions -----
function readDailyForm(form) {
  const checkins = Object.fromEntries(CHECKIN_FIELDS.map((name) => [
    name,
    [...form.querySelectorAll("[name='checkins']:checked")].some((checkbox) => checkbox.value === name)
  ]));
  const output = Object.fromEntries(OUTPUT_FIELDS.map((name) => [name, form.elements.namedItem(name).value]));
  const reflection = Object.fromEntries(REFLECTION_FIELDS.map((name) => [name, form.elements.namedItem(name).value]));
  return { checkins, output, reflection };
}

function handleDailySave(event) {
  event.preventDefault();
  const saved = saveDailyRecord(localDateKey(), readDailyForm(event.currentTarget));
  renderMetrics();
  setText("save-status", saved ? "Today's progress saved." : "Could not save. Check this browser's storage settings.");
}

function handleEventSave(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const values = new FormData(form);
  const item = Object.fromEntries([...values.entries()]);
  try { const saved = form.dataset.editId ? updateEvent(form.dataset.editId,item) : addEvent(item);
  if (!saved) {
    setText("event-status", "Could not save this event in the browser.");
    return;
  }
  delete form.dataset.editId; setText("event-form-title","Add an event");
  form.reset();
  renderEvents();
  renderMetrics(); renderEventMetrics();
  setText("event-status", "EVENT ADDED TO YOUR FIELD NOTES.");
  } catch(error) { setText("event-status",error.message); }
}

function removeEvent(id) {
  if (!deleteEvent(id)) return;
  renderEvents();
  renderMetrics();
}

function makeId() {
  return globalThis.crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

// ----- Future data-source boundary -----
function getExternalPlatformData(platform) {
  return integrations[platform]?.connected ? integrations[platform].data : null;
}

// Small public surface also makes the data rules easy to verify without a browser UI.
globalThis.Semester4Journal = {
  dateUtils,
  getDailyRecord,
  getStatistics,
  getStateSnapshot,
  getStatistics,
  getCurrentStreak,
  hasActivity,
  normalizeDailyRecord,
  restoreDailyForm,
  saveDailyRecord
  ,addEvent, updateEvent, deleteEvent, getEventHistory, getEventStatistics
};

// ----- Start the page -----
function initializeApp() {
  renderQuote();
  renderDates();
  renderMetrics();
  renderDailyForm();
  renderEvents();
  renderEventMetrics();
  renderProfiles();
  document.getElementById("daily-form")?.addEventListener("submit", handleDailySave);
  document.getElementById("event-form")?.addEventListener("submit", handleEventSave);
  ["filter-category","filter-status","filter-sort"].forEach((id)=>document.getElementById(id)?.addEventListener("change",renderEvents));
}

initializeApp();
