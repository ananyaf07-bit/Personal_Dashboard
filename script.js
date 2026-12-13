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
const GITHUB_CACHE_KEY = "semester4GitHub.public.v1";
const GITHUB_USERNAME = "ananyaf07-bit";
const GITHUB_API_BASE = "https://api.github.com";
const LEETCODE_CACHE_KEY = "semester4LeetCode.public.v1";
const LEETCODE_USERNAME = "ananyaf07";
const LEETCODE_GRAPHQL_URL = "https://proxy.cors.dev/https://leetcode.com/graphql";
const CODEFORCES_CACHE_KEY = "semester4Codeforces.public.v1";
const CODEFORCES_USERNAME = "ananyaf07";
const CODEFORCES_API_BASE = "https://codeforces.com/api";
const CODEFORCES_SUBMISSION_WINDOW = 1000;
const CODECHEF_USERNAME = "amaze_card_53";
const CODECHEF_PROFILE_URL = `https://www.codechef.com/users/${CODECHEF_USERNAME}`;
const CODECHEF_MANUAL_KEY = "semester4CodeChef.manual.v1";
const CODECHEF_PUBLIC_CACHE_KEY = "semester4CodeChef.public.v1";
let codeforcesJsonpSequence = 0;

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

// Provider boundary: future platforms can supply their own fetch/normalize/cache layer.
function createPublicProvider({ username, storage = globalThis.localStorage, fetchImpl = globalThis.fetch, now = () => new Date().toISOString() }) {
  const endpoints = {
    profile: `${GITHUB_API_BASE}/users/${encodeURIComponent(username)}`,
    repositories: `${GITHUB_API_BASE}/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=10`,
    events: `${GITHUB_API_BASE}/users/${encodeURIComponent(username)}/events/public?per_page=30`
  };
  const readCache = () => {
    try { const parsed = JSON.parse(storage?.getItem(GITHUB_CACHE_KEY) || "null"); return parsed && parsed.data ? parsed : null; }
    catch { return null; }
  };
  const writeCache = (snapshot) => { try { storage?.setItem(GITHUB_CACHE_KEY, JSON.stringify(snapshot)); } catch {} };
  async function fetchResource(name, cached, force) {
    const headers = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
    const etag = cached?.etags?.[name];
    if (etag && !force) headers["If-None-Match"] = etag;
    const response = await fetchImpl(endpoints[name], { headers });
    if (response.status === 304 && cached?.data?.[name] !== undefined) return { value: cached.data[name], etag: etag || null };
    const rateRemaining = response.headers?.get?.("X-RateLimit-Remaining");
    const retryAfter = response.headers?.get?.("Retry-After");
    let responseMessage = "";
    if (response.status === 403 || response.status === 429) {
      try { responseMessage = (await response.json())?.message || ""; } catch {}
    }
    const rateLimited = response.status === 429 || (response.status === 403 && (
      rateRemaining === "0" || Boolean(retryAfter) || /rate limit|abuse detection/i.test(responseMessage)
    ));
    if (rateLimited) {
      const error = new Error("GitHub API rate limit reached.");
      error.code = "rate_limit";
      error.retryAfter = retryAfter || null;
      error.resetAt = response.headers?.get?.("X-RateLimit-Reset") || null;
      throw error;
    }
    if (response.status === 404 && name === "profile") { const error = new Error("GitHub username was not found."); error.code = "invalid_username"; throw error; }
    if (!response.ok) throw new Error(`GitHub request failed (${response.status}).`);
    return { value: await response.json(), etag: response.headers?.get?.("ETag") || null };
  }
  async function sync({ force = false } = {}) {
    const cached = readCache();
    if (!force && cached?.fetchedAt && Date.now() - Date.parse(cached.fetchedAt) < 15 * 60 * 1000) return { ...cached, cached: true, error: null };
    if (typeof fetchImpl !== "function") return { data: cached?.data || null, fetchedAt: cached?.fetchedAt || null, cached: Boolean(cached), error: "GitHub data is unavailable in this environment." };
    try {
      const names = Object.keys(endpoints);
      const results = await Promise.allSettled(names.map((name) => fetchResource(name, cached, force)));
      const failures = results.filter((result) => result.status === "rejected").map((result) => result.reason);
      const rateLimit = failures.find((error) => error?.code === "rate_limit");
      if (rateLimit) {
        let detail = "Try again later.";
        if (rateLimit.retryAfter) detail = `Try again in ${rateLimit.retryAfter} seconds.`;
        else if (rateLimit.resetAt && Number.isFinite(Number(rateLimit.resetAt))) detail = `Try again after ${new Date(Number(rateLimit.resetAt) * 1000).toLocaleTimeString()}.`;
        return { data: cached?.data || null, fetchedAt: cached?.fetchedAt || null, cached: Boolean(cached), rateLimited: true, error: `GitHub refresh was rate-limited. ${detail}` };
      }
      if (failures.length) throw failures[0];
      const data = Object.fromEntries(names.map((name, index) => [name, results[index].value.value]));
      const snapshot = { data, fetchedAt: now(), etags: Object.fromEntries(names.map((name, index) => [name, results[index].value.etag]).filter(([, etag]) => etag)) };
      writeCache(snapshot);
      return { ...snapshot, cached: false, rateLimited: false, error: null };
    } catch (error) {
      return { data: cached?.data || null, fetchedAt: cached?.fetchedAt || null, cached: Boolean(cached), error: error?.message || "Could not reach GitHub." };
    }
  }
  return { sync, readCache };
}

const githubProvider = createPublicProvider({ username: GITHUB_USERNAME });

// Shared browser cache contract for read-only external providers (LeetCode now,
// and future providers): fresh data is reused, failed refreshes never replace it.
function createCachedProvider({ providerName = "Provider", cacheKey, storage = globalThis.localStorage, now = () => new Date().toISOString(), ttlMs = 30 * 60 * 1000, load }) {
  const readCache = () => {
    try { const value = JSON.parse(storage?.getItem(cacheKey) || "null"); return value && value.data ? value : null; }
    catch { return null; }
  };
  const writeCache = (value) => { try { storage?.setItem(cacheKey, JSON.stringify(value)); } catch {} };
  async function sync({ force = false } = {}) {
    const cached = readCache();
    if (!force && cached?.fetchedAt && Date.now() - Date.parse(cached.fetchedAt) < ttlMs) return { ...cached, cached: true, error: null };
    try {
      const data = await load();
      const result = { data, fetchedAt: now() };
      writeCache(result);
      return { ...result, cached: false, rateLimited: false, error: null };
    } catch (error) {
      const rateLimited = error?.code === "rate_limit";
      const detail = error?.retryAfter ? ` Try again in ${error.retryAfter} seconds.` : " Try again later.";
      const message = rateLimited ? `${providerName} refresh was rate-limited.${detail}` : error?.message || `Could not reach ${providerName}.`;
      return { data: cached?.data || null, fetchedAt: cached?.fetchedAt || null, cached: Boolean(cached), rateLimited, error: message };
    }
  }
  return { sync, readCache };
}

// CodeChef has no official general public statistics API. Manual profile data
// lives in its own key; this optional boundary is ready for a future reliable
// public loader and uses the same cache/error contract as the other providers.
function normalizeCodeChefStats(value = {}, username = CODECHEF_USERNAME) {
  const contests = Array.isArray(value.contests) ? value.contests.map((contest) => ({
    name: typeof contest?.name === "string" ? contest.name.trim() : "",
    date: typeof contest?.date === "string" ? contest.date : "",
    rank: nullableNumber(contest?.rank),
    ratingBefore: nullableNumber(contest?.ratingBefore),
    ratingAfter: nullableNumber(contest?.ratingAfter),
    ratingChange: nullableNumber(contest?.ratingBefore) !== null && nullableNumber(contest?.ratingAfter) !== null
      ? nullableNumber(contest.ratingAfter) - nullableNumber(contest.ratingBefore) : null
  })).filter((contest) => contest.name) : [];
  return {
    username,
    profileUrl: CODECHEF_PROFILE_URL,
    currentRating: nullableNumber(value.currentRating),
    highestRating: nullableNumber(value.highestRating),
    division: typeof value.division === "string" && value.division.trim() ? value.division.trim() : null,
    globalRank: nullableNumber(value.globalRank),
    countryRank: nullableNumber(value.countryRank),
    ratedContests: nullableNumber(value.ratedContests),
    contests
  };
}
function createCodeChefProvider({ username = CODECHEF_USERNAME, storage = globalThis.localStorage, loadPublicData = null, now = () => new Date().toISOString() } = {}) {
  if (typeof loadPublicData !== "function") return {
    async sync() { return { data: null, fetchedAt: null, cached: false, rateLimited: false, error: "Live CodeChef statistics are unavailable; enter profile data manually." }; },
    readCache() { return null; }
  };
  const cache = createCachedProvider({ providerName: "CodeChef", cacheKey: CODECHEF_PUBLIC_CACHE_KEY, storage, now, load: async () => normalizeCodeChefStats(await loadPublicData(username), username) });
  return cache;
}
function createCodeChefManualStore({ storage = globalThis.localStorage, now = () => new Date().toISOString() } = {}) {
  function read() {
    try {
      const value = JSON.parse(storage?.getItem(CODECHEF_MANUAL_KEY) || "null");
      return value && value.data ? { data: normalizeCodeChefStats(value.data), updatedAt: value.updatedAt || null } : null;
    } catch { return null; }
  }
  function save(value) {
    const previous = read();
    const data = normalizeCodeChefStats({ ...(previous?.data || {}), ...value, contests: value.contests ?? previous?.data?.contests ?? [] });
    const snapshot = { data, updatedAt: now(), source: "manual" };
    try { storage?.setItem(CODECHEF_MANUAL_KEY, JSON.stringify(snapshot)); return snapshot; }
    catch { return null; }
  }
  function addContest(value) {
    const previous = read();
    const contests = [...(previous?.data.contests || []), value];
    return save({ ...(previous?.data || {}), contests });
  }
  return { read, save, addContest, key: CODECHEF_MANUAL_KEY };
}
const codechefManualStore = createCodeChefManualStore();
const codechefProvider = createCodeChefProvider();

const LEETCODE_DASHBOARD_QUERY = `query leetcodeDashboard($username: String!) {
  matchedUser(username: $username) {
    username
    profile { ranking }
    submitStats: submitStatsGlobal {
      acSubmissionNum { difficulty count submissions }
      totalSubmissionNum { difficulty count submissions }
    }
  }
  userContestRanking(username: $username) { rating globalRanking }
}`;

function nullableNumber(value) {
  return value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value)) ? Number(value) : null;
}
function leetcodeDifficultyCount(records, difficulty, field = "count") {
  if (!Array.isArray(records)) return null;
  return nullableNumber(records.find((record) => record?.difficulty === difficulty)?.[field]);
}
function normalizeLeetCodeResponse(payload, username = LEETCODE_USERNAME) {
  const user = payload?.data?.matchedUser;
  const gqlErrors = Array.isArray(payload?.errors) ? payload.errors : [];
  const rateError = gqlErrors.find((item) => /rate limit|too many requests|try again later/i.test(item?.message || ""));
  if (rateError) { const error = new Error(rateError.message); error.code = "rate_limit"; throw error; }
  if (!user) {
    const message = gqlErrors[0]?.message || "LeetCode username was not found.";
    const error = new Error(message);
    if (/rate limit|too many requests|try again later/i.test(message)) error.code = "rate_limit";
    else if (/does not exist|no such user|unknown user/i.test(message) || !gqlErrors.length) error.code = "invalid_username";
    throw error;
  }
  if (gqlErrors.length) throw new Error(gqlErrors[0]?.message || "LeetCode returned a partial GraphQL response.");
  const accepted = user.submitStats?.acSubmissionNum;
  const attempts = user.submitStats?.totalSubmissionNum;
  const easy = leetcodeDifficultyCount(accepted, "Easy");
  const medium = leetcodeDifficultyCount(accepted, "Medium");
  const hard = leetcodeDifficultyCount(accepted, "Hard");
  const reportedTotal = leetcodeDifficultyCount(accepted, "All");
  const totalSolved = reportedTotal ?? ([easy, medium, hard].some((value) => value !== null)
    ? [easy, medium, hard].reduce((total, value) => total + (value || 0), 0) : null);
  const acceptedSubmissions = leetcodeDifficultyCount(accepted, "All", "submissions");
  const totalSubmissions = leetcodeDifficultyCount(attempts, "All", "submissions");
  const acceptanceRate = acceptedSubmissions !== null && totalSubmissions > 0
    ? (acceptedSubmissions / totalSubmissions) * 100 : null;
  return {
    username: user.username || username,
    profileUrl: `https://leetcode.com/u/${encodeURIComponent(user.username || username)}/`,
    stats: { totalSolved, easy, medium, hard, totalSubmissions, acceptanceRate },
    contest: { rating: nullableNumber(payload?.data?.userContestRanking?.rating), globalRanking: nullableNumber(payload?.data?.userContestRanking?.globalRanking) }
  };
}
function createLeetCodeProvider({ username = LEETCODE_USERNAME, storage = globalThis.localStorage, fetchImpl = globalThis.fetch, now = () => new Date().toISOString() } = {}) {
  const cache = createCachedProvider({ providerName: "LeetCode", cacheKey: LEETCODE_CACHE_KEY, storage, now, ttlMs: 30 * 60 * 1000, load: async () => {
    if (typeof fetchImpl !== "function") throw new Error("LeetCode data is unavailable in this environment.");
    const request = async (query, variables) => {
      const params = new URLSearchParams({ query, variables: JSON.stringify(variables) });
      const response = await fetchImpl(`${LEETCODE_GRAPHQL_URL}?${params}`, {
        method: "GET", credentials: "omit", headers: { Accept: "application/json" }
      });
      if (response.status === 403 || response.status === 429) {
        let message = "";
        try { message = (await response.json())?.message || ""; } catch {}
        const error = new Error(message || "LeetCode API rate limit reached."); error.code = "rate_limit";
        error.retryAfter = response.headers?.get?.("Retry-After") || null;
        throw error;
      }
      if (!response.ok) throw new Error(`LeetCode request failed (${response.status}).`);
      try { return await response.json(); } catch { throw new Error("LeetCode returned an unreadable response."); }
    };
    const payload = await request(LEETCODE_DASHBOARD_QUERY, { username });
    return normalizeLeetCodeResponse(payload, username);
  } });
  return cache;
}
const leetcodeProvider = createLeetCodeProvider();

function normalizeCodeforcesData(user, ratingHistory, submissions, username = CODEFORCES_USERNAME) {
  const rating = nullableNumber(user?.rating);
  const isRated = rating !== null && rating > 0;
  const history = Array.isArray(ratingHistory) ? ratingHistory.map((contest) => {
    const oldRating = nullableNumber(contest?.oldRating);
    const newRating = nullableNumber(contest?.newRating);
    return {
      contestId: nullableNumber(contest?.contestId),
      name: contest?.contestName || "Contest name unavailable",
      date: nullableNumber(contest?.ratingUpdateTimeSeconds),
      rank: nullableNumber(contest?.rank),
      oldRating,
      newRating,
      change: oldRating !== null && newRating !== null ? newRating - oldRating : null
    };
  }) : [];
  const unique = new Map();
  const attempts = Array.isArray(submissions) ? submissions : [];
  for (const submission of attempts) {
    if (submission?.verdict !== "OK" || !submission.problem) continue;
    const problem = submission.problem;
    const index = typeof problem.index === "string" ? problem.index : null;
    const contestId = nullableNumber(submission.contestId ?? problem.contestId);
    const problemsetName = problem.problemsetName || null;
    const identity = contestId !== null && index ? `${contestId}:${index}` : problemsetName && index ? `${problemsetName}:${index}` : problem.name ? `name:${problem.name}` : null;
    if (!identity || unique.has(identity)) continue;
    unique.set(identity, {
      identity,
      name: problem.name || "Problem name unavailable",
      index,
      contestId,
      problemsetName,
      rating: nullableNumber(problem.rating),
      tags: Array.isArray(problem.tags) ? problem.tags.filter((tag) => typeof tag === "string") : [],
      solvedAt: nullableNumber(submission.creationTimeSeconds)
    });
  }
  return {
    username: user?.handle || username,
    profileUrl: `https://codeforces.com/profile/${encodeURIComponent(user?.handle || username)}`,
    profile: {
      rating: isRated ? rating : null,
      maxRating: nullableNumber(user?.maxRating) > 0 ? nullableNumber(user.maxRating) : null,
      rank: isRated ? user?.rank || null : null,
      maxRank: user?.maxRank || null,
      isRated
    },
    contests: history,
    ratedContestCount: history.length,
    submissionWindow: attempts.length,
    uniqueSolved: unique.size,
    recentSolved: Array.from(unique.values()).slice(0, 10)
  };
}

function requestCodeforcesJsonp(url, documentRef = globalThis.document) {
  return new Promise((resolve, reject) => {
    if (!documentRef?.createElement || !documentRef.head) { reject(new Error("Codeforces JSONP requires a browser document.")); return; }
    const callbackName = `cf_jsonp_${Date.now()}_${++codeforcesJsonpSequence}`;
    const script = documentRef.createElement("script");
    let timeoutId;
    const cleanup = () => {
      if (timeoutId) clearTimeout(timeoutId);
      delete globalThis[callbackName];
      script.onerror = null;
      script.remove?.();
    };
    globalThis[callbackName] = (payload) => { cleanup(); resolve(payload); };
    script.async = true;
    script.onerror = () => { cleanup(); reject(new Error("Could not reach the Codeforces API.")); };
    timeoutId = setTimeout(() => { cleanup(); reject(new Error("Codeforces API request timed out.")); }, 15000);
    script.src = `${url}&jsonp=${encodeURIComponent(callbackName)}`;
    documentRef.head.append(script);
  });
}

function createCodeforcesProvider({ username = CODEFORCES_USERNAME, storage = globalThis.localStorage, requestImpl = requestCodeforcesJsonp, now = () => new Date().toISOString(), nowMs = () => Date.now(), waitImpl = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) } = {}) {
  let lastRequestAt = null;
  const cache = createCachedProvider({ providerName: "Codeforces", cacheKey: CODEFORCES_CACHE_KEY, storage, now, ttlMs: 30 * 60 * 1000, load: async () => {
    if (typeof requestImpl !== "function") throw new Error("Codeforces data is unavailable in this environment.");
    const request = async (method, params) => {
      if (lastRequestAt !== null) {
        const pause = 2100 - (nowMs() - lastRequestAt);
        if (pause > 0) await waitImpl(pause);
      }
      lastRequestAt = nowMs();
      const query = new URLSearchParams(params).toString();
      let payload;
      try { payload = await requestImpl(`${CODEFORCES_API_BASE}/${method}?${query}`, method, params); }
      catch (error) { throw new Error(error?.message || "Could not reach Codeforces."); }
      if (payload?.status === "FAILED") {
        const error = new Error(payload.comment || `Codeforces ${method} returned an API error.`);
        if (/call limit exceeded|rate.?limit|too many requests/i.test(error.message)) error.code = "rate_limit";
        throw error;
      }
      if (payload?.status !== "OK" || !Object.prototype.hasOwnProperty.call(payload, "result")) throw new Error(`Codeforces ${method} returned an invalid API response.`);
      return payload.result;
    };
    const users = await request("user.info", { handles: username });
    if (!Array.isArray(users) || !users[0]?.handle) throw new Error("Codeforces user was not found.");
    const ratingHistory = await request("user.rating", { handle: username });
    const submissions = await request("user.status", { handle: username, from: "1", count: String(CODEFORCES_SUBMISSION_WINDOW) });
    if (!Array.isArray(ratingHistory) || !Array.isArray(submissions)) throw new Error("Codeforces returned an invalid history response.");
    return normalizeCodeforcesData(users[0], ratingHistory, submissions, username);
  } });
  return cache;
}

const codeforcesProvider = createCodeforcesProvider();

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

const GITHUB_EVENT_TYPES = new Set(["PushEvent", "PullRequestEvent", "IssuesEvent", "CreateEvent", "WatchEvent"]);
function describeGitHubEvent(event) {
  const actor = event?.actor?.login || "Someone";
  const repo = event?.repo?.name || "a repository";
  const payload = event?.payload || {};
  switch (event?.type) {
    case "PushEvent": { const count = Array.isArray(payload.commits) ? payload.commits.length : Number(payload.size) || 0; return `${actor} pushed ${count || "some"} commit${count === 1 ? "" : "s"} to ${repo}`; }
    case "PullRequestEvent": return `${actor} ${payload.action || "updated"} a pull request in ${repo}`;
    case "IssuesEvent": return `${actor} ${payload.action || "updated"} an issue in ${repo}`;
    case "CreateEvent": return `${actor} created ${payload.ref_type || "something"}${payload.ref ? ` ${payload.ref}` : ""} in ${repo}`;
    case "WatchEvent": return `${actor} starred ${repo}`;
    default: return `${actor} activity in ${repo}`;
  }
}
function renderGitHub(snapshot) {
  if (!snapshot?.data) return;
  const { profile, repositories, events } = snapshot.data;
  const count = (value) => value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value)) ? String(Number(value)) : "—";
  setText("github-repo-count", count(profile?.public_repos));
  setText("github-followers", count(profile?.followers));
  setText("github-following", count(profile?.following));
  const profileLink = document.getElementById("github-profile-link");
  if (profileLink) { profileLink.href = typeof profile?.html_url === "string" ? profile.html_url : `https://github.com/${GITHUB_USERNAME}`; profileLink.textContent = `@${profile?.login || GITHUB_USERNAME} ↗`; }
  const reposContainer = document.getElementById("github-repositories");
  if (reposContainer) {
    reposContainer.replaceChildren();
    const publicRepos = Array.isArray(repositories) ? repositories.filter((repo) => repo && repo.private !== true) : [];
    if (!publicRepos.length) appendText(reposContainer, "p", "github-empty", "No public repositories to show.");
    publicRepos.forEach((repo) => {
      const card = document.createElement("a"); card.className = "github-repo"; card.href = typeof repo.html_url === "string" ? repo.html_url : `https://github.com/${GITHUB_USERNAME}/${encodeURIComponent(repo.name || "")}`; card.target = "_blank"; card.rel = "noopener noreferrer";
      appendText(card, "h4", "", repo.name || "Untitled repository");
      appendText(card, "p", "", repo.description || "No description provided.");
      const meta = [repo.language || "Language not specified", `★ ${count(repo.stargazers_count)}`, repo.updated_at ? `Updated ${formatGitHubDate(repo.updated_at)}` : "Update date unavailable"];
      appendText(card, "span", "github-meta", meta.join(" · ")); reposContainer.append(card);
    });
  }
  const eventsContainer = document.getElementById("github-events");
  if (eventsContainer) {
    eventsContainer.replaceChildren();
    const useful = Array.isArray(events) ? events.filter((event) => GITHUB_EVENT_TYPES.has(event?.type)).slice(0, 10) : [];
    if (!useful.length) appendText(eventsContainer, "p", "github-empty", "No recent public events found.");
    useful.forEach((event) => {
      const row = document.createElement("article"); row.className = "github-event";
      const link = document.createElement("a"); link.href = `https://github.com/${encodeURIComponent(event?.repo?.name || "")}`; link.target = "_blank"; link.rel = "noopener noreferrer"; link.textContent = describeGitHubEvent(event); row.append(link);
      appendText(row, "time", "github-meta", event?.created_at ? formatGitHubDate(event.created_at) : "Date unavailable"); eventsContainer.append(row);
    });
  }
  setText("github-refreshed", snapshot.fetchedAt ? `LAST REFRESHED · ${new Date(snapshot.fetchedAt).toLocaleString()}` : "Not synced yet");
}
function formatGitHubDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
async function refreshGitHub(force = false) {
  const status = document.getElementById("github-sync-status");
  const button = document.getElementById("github-refresh");
  if (button) button.disabled = true;
  if (status) status.textContent = "Syncing public GitHub data…";
  const snapshot = await githubProvider.sync({ force });
  renderGitHub(snapshot);
  if (status) status.textContent = snapshot.error ? `${snapshot.error}${snapshot.data ? " Showing last successful sync." : " No cached data is available."}` : snapshot.cached ? "Showing recently synced public data." : "Public GitHub data synced.";
  if (button) button.disabled = false;
}

function displayLeetCodeNumber(value) {
  return value === null || value === undefined || !Number.isFinite(Number(value)) ? "—" : Number(value).toLocaleString();
}
function renderLeetCode(snapshot) {
  if (!snapshot?.data) return;
  const { stats = {}, contest = {} } = snapshot.data;
  const profileLink = document.getElementById("leetcode-profile-link");
  if (profileLink) {
    profileLink.href = snapshot.data.profileUrl || `https://leetcode.com/u/${encodeURIComponent(snapshot.data.username || LEETCODE_USERNAME)}/`;
    profileLink.textContent = `@${snapshot.data.username || LEETCODE_USERNAME} ↗`;
  }
  setText("leetcode-total-solved", displayLeetCodeNumber(stats.totalSolved));
  setText("leetcode-easy", displayLeetCodeNumber(stats.easy));
  setText("leetcode-medium", displayLeetCodeNumber(stats.medium));
  setText("leetcode-hard", displayLeetCodeNumber(stats.hard));
  setText("leetcode-submissions", displayLeetCodeNumber(stats.totalSubmissions));
  setText("leetcode-acceptance", stats.acceptanceRate === null || stats.acceptanceRate === undefined ? "—" : `${Number(stats.acceptanceRate).toFixed(1)}%`);
  setText("leetcode-rating", displayLeetCodeNumber(contest.rating));
  setText("leetcode-rank", displayLeetCodeNumber(contest.globalRanking));
  setText("leetcode-refreshed", snapshot.fetchedAt ? `LAST REFRESHED · ${new Date(snapshot.fetchedAt).toLocaleString()}` : "Not synced yet");
}
async function refreshLeetCode(force = false) {
  const status = document.getElementById("leetcode-sync-status");
  const button = document.getElementById("leetcode-refresh");
  if (button) button.disabled = true;
  if (status) status.textContent = "Syncing public LeetCode data…";
  const snapshot = await leetcodeProvider.sync({ force });
  renderLeetCode(snapshot);
  if (status) status.textContent = snapshot.error ? `${snapshot.error}${snapshot.data ? " Showing last successful sync." : " No cached data is available."}` : snapshot.cached ? "Showing recently synced public data." : "Public LeetCode data synced.";
  if (button) button.disabled = false;
}

function formatCodeforcesDate(seconds) {
  const value = Number(seconds);
  return Number.isFinite(value) && value > 0 ? new Date(value * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "Date unavailable";
}
function renderCodeforces(snapshot) {
  if (!snapshot?.data) return;
  const data = snapshot.data;
  const profile = data.profile || {};
  const display = (value) => value === null || value === undefined || !Number.isFinite(Number(value)) ? "—" : Number(value).toLocaleString();
  const link = document.getElementById("codeforces-profile-link");
  if (link) { link.href = data.profileUrl || `https://codeforces.com/profile/${encodeURIComponent(data.username || CODEFORCES_USERNAME)}`; link.textContent = `@${data.username || CODEFORCES_USERNAME} ↗`; }
  setText("codeforces-rating", profile.isRated ? display(profile.rating) : "Unrated");
  setText("codeforces-max-rating", display(profile.maxRating));
  setText("codeforces-rank", profile.isRated ? profile.rank || "—" : "Unrated");
  setText("codeforces-max-rank", profile.maxRank || "—");
  setText("codeforces-contest-count", display(data.ratedContestCount));
  setText("codeforces-solved-count", display(data.uniqueSolved));

  const contestsContainer = document.getElementById("codeforces-contests");
  if (contestsContainer) {
    contestsContainer.replaceChildren();
    const contests = Array.isArray(data.contests) ? [...data.contests].reverse() : [];
    if (!contests.length) appendText(contestsContainer, "p", "github-empty", "No rated contest history found.");
    contests.forEach((contest) => {
      const row = document.createElement("article"); row.className = "codeforces-row";
      const title = document.createElement(contest.contestId ? "a" : "h4");
      if (contest.contestId) { title.href = `https://codeforces.com/contest/${encodeURIComponent(contest.contestId)}`; title.target = "_blank"; title.rel = "noopener noreferrer"; }
      title.textContent = contest.name || "Contest name unavailable"; row.append(title);
      const change = contest.change === null ? "Rating change unavailable" : `${contest.change > 0 ? "+" : ""}${contest.change}`;
      appendText(row, "span", "github-meta", `${formatCodeforcesDate(contest.date)} · Rank ${display(contest.rank)} · ${display(contest.oldRating)} → ${display(contest.newRating)} · ${change}`);
      contestsContainer.append(row);
    });
  }
  const problemsContainer = document.getElementById("codeforces-problems");
  if (problemsContainer) {
    problemsContainer.replaceChildren();
    const problems = Array.isArray(data.recentSolved) ? data.recentSolved : [];
    if (!problems.length) appendText(problemsContainer, "p", "github-empty", "No accepted problems in the available submission window.");
    problems.forEach((problem) => {
      const row = document.createElement("article"); row.className = "codeforces-row";
      const label = `${problem.index ? `${problem.index} · ` : ""}${problem.name || "Problem name unavailable"}`;
      if (problem.contestId && problem.index) {
        const item = document.createElement("a"); item.href = `https://codeforces.com/${problem.problemsetName ? `problemset/problem/${encodeURIComponent(problem.contestId)}` : `contest/${encodeURIComponent(problem.contestId)}/problem`}/${encodeURIComponent(problem.index)}`; item.target = "_blank"; item.rel = "noopener noreferrer"; item.textContent = label; row.append(item);
      } else appendText(row, "h4", "", label);
      const tags = Array.isArray(problem.tags) && problem.tags.length ? problem.tags.join(", ") : "Tags unavailable";
      const rating = problem.rating === null || problem.rating === undefined ? "Rating unavailable" : `Rating ${problem.rating}`;
      appendText(row, "span", "github-meta", `${formatCodeforcesDate(problem.solvedAt)} · ${rating} · ${tags}`);
      problemsContainer.append(row);
    });
  }
  setText("codeforces-refreshed", snapshot.fetchedAt ? `LAST REFRESHED · ${new Date(snapshot.fetchedAt).toLocaleString()}` : "Not synced yet");
}
async function refreshCodeforces(force = false) {
  const status = document.getElementById("codeforces-sync-status");
  const button = document.getElementById("codeforces-refresh");
  if (button) button.disabled = true;
  if (status) status.textContent = "Syncing public Codeforces data…";
  const snapshot = await codeforcesProvider.sync({ force });
  renderCodeforces(snapshot);
  if (status) status.textContent = snapshot.error ? `${snapshot.error}${snapshot.data ? " Showing last successful sync." : " No cached data is available."}` : snapshot.cached ? "Showing recently synced public data." : "Public Codeforces data synced.";
  if (button) button.disabled = false;
}

function renderCodeChef(snapshot = codechefManualStore.read()) {
  const data = snapshot?.data || normalizeCodeChefStats();
  const display = (value) => value === null || value === undefined ? "—" : Number(value).toLocaleString();
  const link = document.getElementById("codechef-profile-link");
  if (link) { link.href = CODECHEF_PROFILE_URL; link.textContent = `@${CODECHEF_USERNAME} ↗`; }
  setText("codechef-rating", data.currentRating === null ? "Unrated" : display(data.currentRating));
  setText("codechef-highest-rating", display(data.highestRating));
  setText("codechef-division", data.division || "—");
  setText("codechef-global-rank", display(data.globalRank));
  setText("codechef-country-rank", display(data.countryRank));
  setText("codechef-contest-count", display(data.ratedContests));
  setText("codechef-updated", snapshot?.updatedAt ? `MANUAL UPDATE · ${new Date(snapshot.updatedAt).toLocaleString()}` : "No manual stats saved");
  const list = document.getElementById("codechef-contests");
  if (list) {
    list.replaceChildren();
    if (!data.contests.length) appendText(list, "p", "github-empty", "Contest history unavailable; add entries manually.");
    [...data.contests].reverse().forEach((contest) => {
      const row = document.createElement("article"); row.className = "codeforces-row";
      appendText(row, "h4", "", contest.name);
      const change = contest.ratingChange === null ? "Change unavailable" : `Change ${contest.ratingChange > 0 ? "+" : ""}${contest.ratingChange}`;
      appendText(row, "span", "github-meta", `${contest.date || "Date unavailable"} · Rank ${display(contest.rank)} · ${display(contest.ratingBefore)} → ${display(contest.ratingAfter)} · ${change}`);
      list.append(row);
    });
  }
  const form = document.getElementById("codechef-stats-form");
  if (form) for (const name of ["currentRating", "highestRating", "division", "globalRank", "countryRank", "ratedContests"]) {
    const field = form.elements.namedItem(name);
    if (field && document.activeElement !== field) field.value = data[name] ?? "";
  }
  const status = document.getElementById("codechef-sync-status");
  if (status) status.textContent = snapshot?.updatedAt ? "Showing manually maintained local statistics. No live sync is available." : "No manual statistics saved. Live CodeChef statistics are unavailable.";
}
function saveCodeChefStats(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const number = (name) => form.elements.namedItem(name).value === "" ? null : Number(form.elements.namedItem(name).value);
  const saved = codechefManualStore.save({ currentRating: number("currentRating"), highestRating: number("highestRating"),
    division: form.elements.namedItem("division").value.trim() || null,
    globalRank: number("globalRank"), countryRank: number("countryRank"), ratedContests: number("ratedContests") });
  if (!saved) { setText("codechef-save-status", "Could not save manual statistics in this browser."); return; }
  renderCodeChef(saved); setText("codechef-save-status", "Manual CodeChef statistics saved locally.");
}
function saveCodeChefContest(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const number = (name) => form.elements.namedItem(name).value === "" ? null : Number(form.elements.namedItem(name).value);
  const saved = codechefManualStore.addContest({ name: form.elements.namedItem("name").value, date: form.elements.namedItem("date").value, rank: number("rank"), ratingBefore: number("ratingBefore"), ratingAfter: number("ratingAfter") });
  if (!saved) { setText("codechef-save-status", "Could not save contest history in this browser."); return; }
  form.reset(); renderCodeChef(saved); setText("codechef-save-status", "Contest added to manual CodeChef history.");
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
  ,addEvent, updateEvent, deleteEvent, getEventHistory, getEventStatistics,
  createPublicProvider, describeGitHubEvent, githubCacheKey: GITHUB_CACHE_KEY
  ,createCachedProvider, createLeetCodeProvider, normalizeLeetCodeResponse,
  leetcodeCacheKey: LEETCODE_CACHE_KEY,
  createCodeforcesProvider, normalizeCodeforcesData, requestCodeforcesJsonp, codeforcesCacheKey: CODEFORCES_CACHE_KEY,
  createCodeChefProvider, normalizeCodeChefStats, createCodeChefManualStore,
  codechefManualKey: CODECHEF_MANUAL_KEY, codechefPublicCacheKey: CODECHEF_PUBLIC_CACHE_KEY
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
  if (document.getElementById("github-repositories")) {
    const cached = githubProvider.readCache();
    if (cached) renderGitHub(cached);
    refreshGitHub(false);
    document.getElementById("github-refresh")?.addEventListener("click", () => refreshGitHub(true));
  }
  if (document.getElementById("leetcode-total-solved")) {
    const cached = leetcodeProvider.readCache();
    if (cached) renderLeetCode(cached);
    refreshLeetCode(false);
    document.getElementById("leetcode-refresh")?.addEventListener("click", () => refreshLeetCode(true));
  }
  if (document.getElementById("codeforces-solved-count")) {
    const cached = codeforcesProvider.readCache();
    if (cached) renderCodeforces(cached);
    refreshCodeforces(false);
    document.getElementById("codeforces-refresh")?.addEventListener("click", () => refreshCodeforces(true));
  }
  if (document.getElementById("codechef-profile-link")) {
    renderCodeChef();
    document.getElementById("codechef-refresh")?.addEventListener("click", () => renderCodeChef(codechefManualStore.read()));
    document.getElementById("codechef-stats-form")?.addEventListener("submit", saveCodeChefStats);
    document.getElementById("codechef-contest-form")?.addEventListener("submit", saveCodeChefContest);
  }
  document.getElementById("daily-form")?.addEventListener("submit", handleDailySave);
  document.getElementById("event-form")?.addEventListener("submit", handleEventSave);
  ["filter-category","filter-status","filter-sort"].forEach((id)=>document.getElementById(id)?.addEventListener("change",renderEvents));
}

initializeApp();
