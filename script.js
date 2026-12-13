// Semester 04 — personal field journal
// The page, data, storage, and future integrations are kept in separate sections.

const STORAGE_KEY = "semester4Journal.v1";
const LEGACY_STORAGE_KEY = "semester4Data";
const DATA_VERSION = 4;
const ACTIVE_SEMESTER_ID = "semester-4";
const SEMESTER_START = "2026-12-25";
const DEFAULT_GOALS = { dsa: 300, openSource: 10, codeforcesContests: 30, codechefContests: 20 };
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
let currentGitHubPullRequests = [];
let currentGitHubRepositoryCandidates = [];
let currentPlatformEvidenceSignals = [];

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
  const semester = emptySemesterWorkspace();
  return {
    version: DATA_VERSION,
    activeSemesterId: ACTIVE_SEMESTER_ID,
    semesters: { [ACTIVE_SEMESTER_ID]: semester },
    integrations: { github: null, leetcode: null, codeforces: null, codechef: null },
    career: emptyCareerData()
  };
}

function emptySemesterWorkspace(overrides = {}) {
  return {
    id: String(overrides.id || ACTIVE_SEMESTER_ID), name: String(overrides.name || "Semester 4"),
    startDate: isValidDateKey(overrides.startDate) ? overrides.startDate : SEMESTER_START,
    goals: { ...DEFAULT_GOALS, ...(overrides.goals && typeof overrides.goals === "object" ? overrides.goals : {}) },
    days: {}, events: [], legacyTotals: emptyLegacyTotals(), milestones: [], weeklyReviews: [], ...overrides
  };
}

const CAREER_COLLECTIONS = ["skills", "applications", "organisations", "contributions", "programmeApplications", "projects", "milestones", "weeklyReviews"];
function emptyCareerData() { return Object.fromEntries(CAREER_COLLECTIONS.map((name) => [name, []])); }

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
  const normalizeEvents = (events) => Array.isArray(events) ? events.filter((event) => event && typeof event === "object" && !Array.isArray(event)).map((event) => ({
    ...event, id: String(event.id || makeId()), name: String(event.name || ""), category: event.category || event.type || "Other",
    startDate: event.startDate || event.date || "", endDate: event.endDate || "", status: event.status || "Interested",
    organiser: event.organiser || "", locationType: event.locationType || "", location: event.location || "", url: event.url || "", description: event.description || "",
    teamMembers: event.teamMembers || "", networking: event.networking || event.people || "", technologies: event.technologies || "", projectName: event.projectName || event.project || "", projectDescription: event.projectDescription || "", projectUrl: event.projectUrl || "", outcome: event.outcome || "", achievements: event.achievements || "", reflection: event.reflection || event.notes || ""
  })) : [];
  normalized.integrations = { ...normalized.integrations, ...(parsed.integrations || {}) };
  const oldCareer = parsed.career && typeof parsed.career === "object" ? parsed.career : {};
  normalized.career = Object.fromEntries(CAREER_COLLECTIONS.map((name) => [name,
    Array.isArray(oldCareer[name]) ? oldCareer[name].filter((item) => item && typeof item === "object" && !Array.isArray(item)).map((item) => ({ ...item, id: String(item.id || makeId()) })) : []
  ]));
  const normalizeWorkspace = (raw, id) => {
    const workspace = emptySemesterWorkspace({ ...(raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}), id });
    workspace.id = id;
    workspace.name = String(workspace.name || (id === ACTIVE_SEMESTER_ID ? "Semester 4" : id));
    workspace.startDate = isValidDateKey(workspace.startDate) ? workspace.startDate : SEMESTER_START;
    workspace.goals = Object.fromEntries(Object.entries(DEFAULT_GOALS).map(([name, fallback]) => [name, safeNumber(workspace.goals?.[name]) || fallback]));
    workspace.legacyTotals = Object.fromEntries(Object.keys(emptyLegacyTotals()).map((name) => [name, safeNumber(workspace.legacyTotals?.[name])]));
    workspace.events = normalizeEvents(workspace.events);
    workspace.milestones = Array.isArray(workspace.milestones) ? workspace.milestones.filter((item) => item && typeof item === "object" && !Array.isArray(item)).map((item) => ({ ...item, id: String(item.id || makeId()) })) : [];
    workspace.weeklyReviews = Array.isArray(workspace.weeklyReviews) ? workspace.weeklyReviews.filter((item) => item && typeof item === "object" && !Array.isArray(item)).map((item) => ({ ...item, id: String(item.id || makeId()) })) : [];
    const days = workspace.days && typeof workspace.days === "object" && !Array.isArray(workspace.days) ? workspace.days : {};
    workspace.days = Object.fromEntries(Object.entries(days).filter(([dateKey, record]) => isValidDateKey(dateKey) && record && typeof record === "object" && !Array.isArray(record)).map(([dateKey, record]) => [dateKey, normalizeDailyRecord(dateKey, record)]));
    return workspace;
  };
  const storedSemesters = parsed.semesters && typeof parsed.semesters === "object" && !Array.isArray(parsed.semesters) ? parsed.semesters : null;
  if (storedSemesters) {
    normalized.semesters = Object.fromEntries(Object.entries(storedSemesters).filter(([id, item]) => /^[a-z0-9-]{1,40}$/i.test(id) && item && typeof item === "object" && !Array.isArray(item)).map(([id, item]) => [id, normalizeWorkspace(item, id)]));
  } else {
    const legacySemester = emptySemesterWorkspace({
      id: ACTIVE_SEMESTER_ID, name: "Semester 4", startDate: SEMESTER_START, goals: DEFAULT_GOALS,
      days: parsed.days && typeof parsed.days === "object" && !Array.isArray(parsed.days) ? parsed.days : {},
      events: parsed.events, legacyTotals: parsed.legacyTotals
    });
    normalized.semesters = { [ACTIVE_SEMESTER_ID]: normalizeWorkspace(legacySemester, ACTIVE_SEMESTER_ID) };
  }
  if (!Object.keys(normalized.semesters).length) normalized.semesters[ACTIVE_SEMESTER_ID] = emptySemesterWorkspace();
  normalized.activeSemesterId = typeof parsed.activeSemesterId === "string" && normalized.semesters[parsed.activeSemesterId]
    ? parsed.activeSemesterId : (normalized.semesters[ACTIVE_SEMESTER_ID] ? ACTIVE_SEMESTER_ID : Object.keys(normalized.semesters)[0]);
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
        const workspace = migrated.semesters[ACTIVE_SEMESTER_ID];
        workspace.legacyTotals = Object.fromEntries(Object.keys(workspace.legacyTotals).map((name) => [name, safeNumber(old[name])]));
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

function getActiveSemesterWorkspace(source = state) {
  const id = source.activeSemesterId || ACTIVE_SEMESTER_ID;
  return source.semesters?.[id] || source.semesters?.[ACTIVE_SEMESTER_ID] || emptySemesterWorkspace();
}
function withActiveSemesterChanges(changes, source = state) {
  const id = source.activeSemesterId || ACTIVE_SEMESTER_ID;
  const current = getActiveSemesterWorkspace(source);
  return { ...source, version: DATA_VERSION, semesters: { ...(source.semesters || {}), [id]: { ...current, ...changes } } };
}
function getCanonicalStateSnapshot() { return JSON.parse(JSON.stringify(state)); }
function getCurrentSemesterSnapshot() { return JSON.parse(JSON.stringify(getActiveSemesterWorkspace())); }

function getStateSnapshot() {
  const snapshot = getCanonicalStateSnapshot(), workspace = getActiveSemesterWorkspace(snapshot);
  return { ...snapshot, days: workspace.days, events: workspace.events, legacyTotals: workspace.legacyTotals };
}

const CAREER_REQUIRED = {
  skills: ["name", "category", "status"], applications: ["company", "role", "status"],
  organisations: ["name", "programme", "status"], contributions: ["repository", "status"],
  programmeApplications: ["programme", "status"], projects: ["name", "status"],
  milestones: ["title", "date"], weeklyReviews: ["weekOf"]
};
const CAREER_STATUSES = {
  skills: ["Not Started", "Learning", "Practising", "Project Applied", "Completed"],
  applications: ["Interested", "Preparing", "Applied", "Assessment", "Interview", "Offer", "Rejected", "Withdrawn"],
  organisations: ["Exploring", "Interested", "Contributing", "Applied", "Accepted", "Inactive"],
  contributions: ["Investigating", "In Progress", "PR Opened", "Changes Requested", "Merged", "Closed"],
  programmeApplications: ["Researching", "Preparing", "Submitted", "Interview", "Accepted", "Rejected", "Withdrawn"],
  projects: ["Planning", "In Progress", "Completed", "Deployed", "Archived"]
};
const CAREER_DATE_FIELDS = {
  skills: ["startDate", "targetDate"], applications: ["applicationDate", "deadline"],
  contributions: ["dateOpened", "dateMerged"], programmeApplications: ["applicationDate", "deadline"],
  projects: ["startDate", "completionDate"], milestones: ["date"], weeklyReviews: ["weekOf"]
};
function normalizeCareerInput(collection, input) {
  if (!CAREER_COLLECTIONS.includes(collection)) throw new Error("Unknown career collection.");
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Enter a valid record.");
  const item = { ...input };
  for (const field of CAREER_REQUIRED[collection]) {
    if (!String(item[field] || "").trim()) throw new Error(`${field} is required.`);
    item[field] = String(item[field]).trim();
  }
  if (CAREER_STATUSES[collection] && !CAREER_STATUSES[collection].includes(item.status)) throw new Error("Choose a valid status.");
  for (const field of CAREER_DATE_FIELDS[collection] || []) {
    if (item[field] && !isValidDateKey(item[field])) throw new Error(`Enter a valid ${field}.`);
    item[field] = item[field] || "";
  }
  for (const [key, value] of Object.entries(item)) {
    if (key === "id" || key === "createdAt" || key === "updatedAt") continue;
    if (value === null || value === undefined) item[key] = "";
    else if (typeof value === "string") item[key] = value.trim();
  }
  return item;
}
function careerIdentity(collection, item) {
  if (collection === "skills") return `${item.category.toLowerCase()}|${item.name.toLowerCase()}`;
  if (collection === "projects") return item.name.toLowerCase();
  if (collection === "organisations") return `${item.programme.toLowerCase()}|${item.name.toLowerCase()}`;
  if (collection === "contributions" && item.prUrl) return item.prUrl.toLowerCase();
  if (collection === "contributions" && item.issueUrl) return `${item.repository.toLowerCase()}|${item.issueUrl.toLowerCase()}`;
  if (collection === "contributions" && item.prTitle) return `${item.repository.toLowerCase()}|${item.prTitle.toLowerCase()}|${item.dateOpened}`;
  if (collection === "applications") return `${item.company.toLowerCase()}|${item.role.toLowerCase()}|${item.applicationDate}`;
  if (collection === "programmeApplications") return `${item.programme.toLowerCase()}|${String(item.organisation || "").toLowerCase()}|${item.applicationDate}`;
  if (collection === "weeklyReviews") return item.weekOf;
  return null;
}
function addCareerRecord(collection, input) {
  const item = normalizeCareerInput(collection, input);
  const existing = state.career[collection];
  if (item.id && CAREER_COLLECTIONS.some((name) => state.career[name].some((record) => record.id === item.id))) throw new Error("Record ID already exists.");
  const identity = careerIdentity(collection, item);
  if (identity && existing.some((record) => careerIdentity(collection, record) === identity)) throw new Error("A matching record already exists.");
  const timestamp = new Date().toISOString();
  const record = { ...item, id: String(item.id || makeId()), createdAt: item.createdAt || timestamp, updatedAt: timestamp };
  if (collection === "applications") record.statusHistory = [{ status: record.status, date: record.applicationDate || localDateKey() }];
  const nextState = { ...state, career: { ...state.career, [collection]: [...existing, record] } };
  if (!journalStorage.save(nextState)) return false;
  state = nextState; return record.id;
}
function updateCareerRecord(collection, id, changes) {
  if (!CAREER_COLLECTIONS.includes(collection)) throw new Error("Unknown career collection.");
  const existing = state.career[collection];
  const index = existing.findIndex((record) => record.id === id);
  if (index < 0) return false;
  const item = normalizeCareerInput(collection, { ...existing[index], ...changes, id });
  const identity = careerIdentity(collection, item);
  if (identity && existing.some((record, current) => current !== index && careerIdentity(collection, record) === identity)) throw new Error("A matching record already exists.");
  const updatedAt = new Date().toISOString();
  const records = [...existing];
  const statusHistory = collection === "applications" && item.status !== existing[index].status
    ? [...(Array.isArray(existing[index].statusHistory) ? existing[index].statusHistory : []), { status: item.status, date: localDateKey() }]
    : existing[index].statusHistory;
  records[index] = { ...existing[index], ...item, ...(collection === "applications" ? { statusHistory } : {}), id, updatedAt };
  const nextState = { ...state, career: { ...state.career, [collection]: records } };
  if (!journalStorage.save(nextState)) return false;
  state = nextState; return true;
}
function deleteCareerRecord(collection, id) {
  if (!CAREER_COLLECTIONS.includes(collection)) throw new Error("Unknown career collection.");
  const records = state.career[collection];
  const nextRecords = records.filter((record) => record.id !== id);
  if (nextRecords.length === records.length) return false;
  const nextState = { ...state, career: { ...state.career, [collection]: nextRecords } };
  if (!journalStorage.save(nextState)) return false;
  state = nextState; return true;
}
function listCareerRecords(collection, { status = "", category = "", sort = "date-desc", query = "" } = {}) {
  if (!CAREER_COLLECTIONS.includes(collection)) return [];
  const field = collection === "applications" ? "applicationDate" : collection === "skills" ? "name" : collection === "milestones" ? "date" : collection === "weeklyReviews" ? "weekOf" : "updatedAt";
  return state.career[collection].filter((item) => (!status || item.status === status) && (!category || item.category === category) && (!query || JSON.stringify(item).toLowerCase().includes(query.toLowerCase())))
    .slice().sort((a, b) => {
      if (sort === "deadline-asc") return (a.deadline || "9999-12-31").localeCompare(b.deadline || "9999-12-31");
      if (sort === "application-desc") return (b.applicationDate || "").localeCompare(a.applicationDate || "");
      return String(b[field] || "").localeCompare(String(a[field] || ""));
    }).map((item) => ({ ...item }));
}
function getCareerAnalytics(referenceDate = localDateKey()) {
  const career = state.career;
  const countByStatus = (items) => Object.fromEntries([...new Set([...items.map((item) => item.status).filter(Boolean)])].map((status) => [status, items.filter((item) => item.status === status).length]));
  const upcomingDeadlines = [...career.applications, ...career.programmeApplications].filter((item) => isValidDateKey(item.deadline) && item.deadline >= referenceDate).sort((a, b) => a.deadline.localeCompare(b.deadline));
  const usedSkills = new Set(career.projects.flatMap((project) => String(project.skills || "").split(/[,\n]/).map((skill) => skill.trim().toLowerCase()).filter(Boolean)));
  return {
    skillsByStatus: countByStatus(career.skills), skillsAppliedInProjects: career.skills.filter((skill) => usedSkills.has(skill.name.toLowerCase())).length,
    applicationsByStatus: countByStatus(career.applications), upcomingDeadlines,
    contributionsOpened: career.contributions.filter((item) => Boolean(item.prUrl || item.dateOpened) || ["PR Opened", "Changes Requested", "Merged"].includes(item.status)).length,
    contributionsMerged: career.contributions.filter((item) => item.status === "Merged").length,
    organisationsExplored: career.organisations.length,
    projectsCompleted: career.projects.filter((item) => ["Completed", "Deployed"].includes(item.status)).length,
    projectsDeployed: career.projects.filter((item) => item.status === "Deployed").length,
    milestones: career.milestones.length
  };
}

const SEMESTER_RECORD_COLLECTIONS = ["milestones", "weeklyReviews"];
function addSemesterRecord(collection, input) {
  if (!SEMESTER_RECORD_COLLECTIONS.includes(collection)) throw new Error("Unknown semester collection.");
  const item = normalizeCareerInput(collection, input), workspace = getActiveSemesterWorkspace();
  if (item.id && SEMESTER_RECORD_COLLECTIONS.some((name) => (workspace[name] || []).some((record) => record.id === item.id))) throw new Error("Semester record ID already exists.");
  const identity = careerIdentity(collection, item);
  const existing = workspace[collection] || [];
  if (identity && existing.some((record) => careerIdentity(collection, record) === identity)) throw new Error("A matching semester record already exists.");
  const record = { ...item, id: String(item.id || makeId()), createdAt: item.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
  const nextState = withActiveSemesterChanges({ [collection]: [...existing, record] });
  if (!journalStorage.save(nextState)) return false;
  state = nextState; return record.id;
}
function updateSemesterRecord(collection, id, changes) {
  if (!SEMESTER_RECORD_COLLECTIONS.includes(collection)) throw new Error("Unknown semester collection.");
  const workspace = getActiveSemesterWorkspace(), records = workspace[collection] || [], index = records.findIndex((record) => record.id === id);
  if (index < 0) return false;
  const item = normalizeCareerInput(collection, { ...records[index], ...changes, id });
  const identity = careerIdentity(collection, item);
  if (identity && records.some((record, current) => current !== index && careerIdentity(collection, record) === identity)) throw new Error("A matching semester record already exists.");
  const nextRecords = [...records]; nextRecords[index] = { ...records[index], ...item, id, updatedAt: new Date().toISOString() };
  const nextState = withActiveSemesterChanges({ [collection]: nextRecords });
  if (!journalStorage.save(nextState)) return false;
  state = nextState; return true;
}
function deleteSemesterRecord(collection, id) {
  if (!SEMESTER_RECORD_COLLECTIONS.includes(collection)) throw new Error("Unknown semester collection.");
  const workspace = getActiveSemesterWorkspace(), records = workspace[collection] || [], nextRecords = records.filter((record) => record.id !== id);
  if (nextRecords.length === records.length) return false;
  const nextState = withActiveSemesterChanges({ [collection]: nextRecords });
  if (!journalStorage.save(nextState)) return false;
  state = nextState; return true;
}
function listSemesterRecords(collection) {
  if (!SEMESTER_RECORD_COLLECTIONS.includes(collection)) return [];
  return (getActiveSemesterWorkspace()[collection] || []).map((record) => ({ ...record }));
}
function updateSemesterGoals(goals) {
  if (!goals || typeof goals !== "object" || Array.isArray(goals)) throw new Error("Enter valid semester goals.");
  const current = getActiveSemesterWorkspace().goals;
  const nextGoals = { ...current };
  for (const key of Object.keys(DEFAULT_GOALS)) {
    if (goals[key] === undefined) continue;
    const value = Number(goals[key]);
    if (!Number.isInteger(value) || value < 1) throw new Error("Semester goals must be positive whole numbers.");
    nextGoals[key] = value;
  }
  const nextState = withActiveSemesterChanges({ goals: nextGoals });
  if (!journalStorage.save(nextState)) return false;
  state = nextState; return true;
}

function exportApplicationData() {
  const snapshot = getCanonicalStateSnapshot();
  const stripCredentials = (value) => {
    if (Array.isArray(value)) return value.map(stripCredentials);
    if (!value || typeof value !== "object") return value;
    return Object.fromEntries(Object.entries(value).filter(([key]) => !/(token|password|cookie|secret|authorization|credential|api[_-]?key|private[_-]?key|session|^auth$)/i.test(key)).map(([key, nested]) => [key, stripCredentials(nested)]));
  };
  let codechefManual = null;
  try {
    const saved = JSON.parse(globalThis.localStorage?.getItem(CODECHEF_MANUAL_KEY) || "null");
    if (saved?.data) codechefManual = { data: normalizeCodeChefStats(saved.data), updatedAt: saved.updatedAt || null, source: "manual" };
  } catch {}
  return JSON.stringify({ format: "semester4-command-center", schemaVersion: DATA_VERSION, exportedAt: new Date().toISOString(), data: stripCredentials(snapshot), ...(codechefManual ? { codechefManual: stripCredentials(codechefManual) } : {}) }, null, 2);
}
function importApplicationData(serialized, { confirmed = false } = {}) {
  if (!confirmed) throw new Error("Confirm replacement before importing data.");
  let backup;
  try { backup = typeof serialized === "string" ? JSON.parse(serialized) : serialized; } catch { throw new Error("Backup is not valid JSON."); }
  if (!backup || backup.format !== "semester4-command-center" || !Number.isInteger(backup.schemaVersion) || backup.schemaVersion > DATA_VERSION || !backup.data || typeof backup.data !== "object") throw new Error("Backup format or schema version is not supported.");
  const candidate = normalizeState(backup.data);
  const hasLegacyWorkspace = backup.data.days && typeof backup.data.days === "object" && !Array.isArray(backup.data.days) && Array.isArray(backup.data.events);
  if (!hasLegacyWorkspace && (!backup.data.semesters || typeof backup.data.semesters !== "object" || Array.isArray(backup.data.semesters) || !candidate.semesters[candidate.activeSemesterId])) throw new Error("Backup is missing required semester collections.");
  for (const [semesterId, workspace] of Object.entries(candidate.semesters)) {
    const raw = backup.data.semesters?.[semesterId] || (semesterId === ACTIVE_SEMESTER_ID ? backup.data : null);
    if (raw?.days !== undefined && (!raw.days || typeof raw.days !== "object" || Array.isArray(raw.days))) throw new Error(`Backup ${semesterId} daily records are invalid.`);
    if (raw?.events !== undefined && !Array.isArray(raw.events)) throw new Error(`Backup ${semesterId} event records are invalid.`);
    const workspaceRawDays = raw?.days ?? workspace.days;
    for (const [dateKey, record] of Object.entries(workspaceRawDays)) if (!isValidDateKey(dateKey) || !record || typeof record !== "object" || Array.isArray(record)) throw new Error(`Backup ${semesterId} contains an invalid daily record.`);
    const eventIds = new Set();
    const workspaceRawEvents = raw?.events ?? workspace.events;
    for (const event of workspaceRawEvents) {
      if (!event || typeof event !== "object" || Array.isArray(event)) throw new Error(`Backup ${semesterId} contains an invalid event record.`);
      validateEvent({ ...event, category: event.category || event.type || "Other", status: event.status || "Interested", startDate: event.startDate || event.date || "" });
      if (event.id && eventIds.has(String(event.id))) throw new Error(`Backup ${semesterId} contains duplicate event IDs.`);
      if (event.id) eventIds.add(String(event.id));
    }
    for (const collection of SEMESTER_RECORD_COLLECTIONS) {
      const records = raw?.[collection] ?? workspace[collection];
      if (!Array.isArray(records)) throw new Error(`Backup ${semesterId} ${collection} collection is invalid.`);
      const ids = new Set(), identities = new Set();
      for (const record of records) {
        if (!record || typeof record !== "object" || Array.isArray(record) || typeof record.id !== "string" || !record.id) throw new Error(`Backup ${semesterId} ${collection} contains an invalid record ID.`);
        if (ids.has(record.id)) throw new Error(`Backup ${semesterId} ${collection} contains a duplicate ID.`);
        ids.add(record.id); normalizeCareerInput(collection, record);
        const identity = careerIdentity(collection, record);
        if (identity && identities.has(identity)) throw new Error(`Backup ${semesterId} ${collection} contains duplicate records.`);
        if (identity) identities.add(identity);
      }
    }
  }
  const globalCareerIds = new Set();
  for (const collection of CAREER_COLLECTIONS) {
    if (backup.data.career && backup.data.career[collection] !== undefined && !Array.isArray(backup.data.career[collection])) throw new Error(`Backup ${collection} collection is invalid.`);
    const rawRecords = backup.data.career?.[collection] || [];
    const rawIds = new Set();
    for (const record of rawRecords) {
      if (!record || typeof record !== "object" || Array.isArray(record) || typeof record.id !== "string" || !record.id) throw new Error(`Backup ${collection} contains an invalid record ID.`);
      if (rawIds.has(record.id) || globalCareerIds.has(record.id)) throw new Error(`Backup ${collection} contains a duplicate ID.`);
      rawIds.add(record.id);
      globalCareerIds.add(record.id);
    }
    const ids = new Set(), identities = new Set();
    for (const item of candidate.career[collection]) {
      normalizeCareerInput(collection, item);
      if (!item.id || ids.has(item.id)) throw new Error(`Backup ${collection} contains a missing or duplicate ID.`);
      ids.add(item.id);
      const identity = careerIdentity(collection, item);
      if (identity && identities.has(identity)) throw new Error(`Backup ${collection} contains duplicate records.`);
      if (identity) identities.add(identity);
    }
  }
  let normalizedCodeChef = null;
  if (backup.codechefManual !== undefined && backup.codechefManual !== null) {
    if (!backup.codechefManual.data || typeof backup.codechefManual.data !== "object" || Array.isArray(backup.codechefManual.data)) throw new Error("Backup CodeChef manual statistics are invalid.");
    normalizedCodeChef = { data: normalizeCodeChefStats(backup.codechefManual.data), updatedAt: typeof backup.codechefManual.updatedAt === "string" ? backup.codechefManual.updatedAt : null, source: "manual" };
  }
  const previousState = state;
  let previousCodeChef = null;
  try { previousCodeChef = globalThis.localStorage?.getItem(CODECHEF_MANUAL_KEY) ?? null; } catch {}
  if (!journalStorage.save(candidate)) throw new Error("Could not save imported data; existing data remains unchanged.");
  if (normalizedCodeChef) {
    try { globalThis.localStorage?.setItem(CODECHEF_MANUAL_KEY, JSON.stringify(normalizedCodeChef)); }
    catch {
      journalStorage.save(previousState);
      try { if (previousCodeChef === null) globalThis.localStorage?.removeItem(CODECHEF_MANUAL_KEY); else globalThis.localStorage?.setItem(CODECHEF_MANUAL_KEY, previousCodeChef); } catch {}
      throw new Error("Could not restore imported CodeChef data; existing journal data was restored.");
    }
  }
  state = candidate;
  return true;
}

const CAREER_CARD_FIELDS = {
  skills: ["category", "status", "level", "startDate", "targetDate", "resources", "relatedProjects", "evidence", "notes"],
  applications: ["role", "status", "applicationDate", "deadline", "workMode", "location", "requiredSkills", "resumeVersion", "interviewDates", "followUpDates", "url", "outcome", "notes", "statusHistory"],
  organisations: ["programme", "status", "interestLevel", "repositoryUrl", "technologies", "projectIdeas", "issuesExplored", "mentor", "notes"],
  contributions: ["repository", "status", "prTitle", "dateOpened", "dateMerged", "technologies", "issueUrl", "prUrl", "learningNotes"],
  programmeApplications: ["status", "organisation", "applicationDate", "deadline", "proposal", "notes"],
  projects: ["status", "category", "techStack", "startDate", "completionDate", "description", "githubUrl", "deploymentUrl", "features", "skills", "challenges", "imageRefs", "notes"],
  milestones: ["date", "category", "url", "notes"],
  weeklyReviews: ["learned", "built", "contributed", "applicationsCompleted", "achievement", "improvement", "nextPriority"]
};
const SKILL_STARTER_CATALOG = {
  "Programming": ["Java", "Python", "Object-Oriented Programming"],
  "DSA and Competitive Programming": ["Data Structures and Algorithms", "Problem-solving patterns", "Competitive Programming"],
  "Backend Development": ["Spring Boot", "REST APIs", "PostgreSQL", "SQL", "JPA/Hibernate"],
  "AI and Machine Learning": ["NumPy", "Pandas", "Scikit-learn", "PyTorch", "LLM APIs", "RAG", "AI Agents", "FastAPI"],
  "Developer Tools": ["Git and GitHub", "Linux", "Docker", "Testing", "Cloud Fundamentals"]
};
function renderSkillSuggestions() {
  const host = document.getElementById("skill-suggestions"); if (!host) return;
  host.replaceChildren();
  const heading = document.createElement("p"); heading.className = "eyebrow"; heading.textContent = "STARTER SKILLS · ADD ONLY WHAT YOU ARE PURSUING"; host.append(heading);
  for (const [category, skills] of Object.entries(SKILL_STARTER_CATALOG)) {
    const group = document.createElement("div"); group.className = "skill-suggestion-group"; appendText(group, "strong", "", category);
    skills.forEach((name) => {
      if (state.career.skills.some((skill) => skill.name.toLowerCase() === name.toLowerCase() && skill.category === category)) return;
      const button = document.createElement("button"); button.type = "button"; button.textContent = `+ ${name}`; button.dataset.skillName = name; button.dataset.skillCategory = category; group.append(button);
    });
    if (group.querySelector("button")) host.append(group);
  }
}
function careerTitle(collection, item) { return item.name || item.company || item.title || item.programme || item.repository || item.weekOf || "Career record"; }
function renderCareerCollection(collection, options = {}) {
  const hostId = collection === "programmeApplications" ? "programme-applications-list" : `${collection}-list`;
  const host = document.getElementById(hostId); if (!host) return;
  host.replaceChildren();
  const records = listCareerRecords(collection, options);
  if (!records.length) {
    appendText(host, "p", "career-empty", collection === "applications" ? "No opportunities recorded yet. Save one as Interested or Preparing to start your pipeline." : `No ${collection === "weeklyReviews" ? "weekly reviews" : collection} recorded yet.`);
    return;
  }
  records.forEach((item) => {
    const card = document.createElement("article"); card.className = "career-card";
    const heading = document.createElement("div"); heading.className = "career-card-heading";
    appendText(heading, "h3", "", careerTitle(collection, item)); if (item.status) appendText(heading, "span", "career-status", item.status); card.append(heading);
    const details = document.createElement("dl"); details.className = "career-card-details";
    for (const field of CAREER_CARD_FIELDS[collection] || []) {
      const value = item[field]; if (value === null || value === undefined || value === "") continue;
      const row = document.createElement("div"), term = document.createElement("dt"), description = document.createElement("dd");
      term.textContent = field.replace(/([A-Z])/g, " $1");
      if (["url", "repositoryUrl", "issueUrl", "prUrl", "githubUrl", "deploymentUrl", "evidence"].includes(field) && /^https:\/\//i.test(value)) {
        const anchor = document.createElement("a"); anchor.href = value; anchor.target = "_blank"; anchor.rel = "noopener noreferrer"; anchor.textContent = value; description.append(anchor);
      } else if (field === "statusHistory" && Array.isArray(value)) description.textContent = value.map((entry) => `${entry.status} · ${entry.date}`).join(" → ");
      else description.textContent = String(value);
      row.append(term, description); details.append(row);
    }
    card.append(details);
    const actions = document.createElement("div"); actions.className = "career-card-actions";
    for (const action of ["edit", "delete"]) { const button = document.createElement("button"); button.type = "button"; button.textContent = action.toUpperCase(); button.dataset.careerAction = action; button.dataset.collection = collection; button.dataset.id = item.id; actions.append(button); }
    card.append(actions); host.append(card);
  });
}
function renderCareerDashboard() {
  const snapshot = getStateSnapshot(), stats = getCareerAnalytics(), metrics = document.getElementById("career-metrics");
  if (metrics) {
    metrics.replaceChildren();
    const entries = [["Skills in roadmap", snapshot.career.skills.length], ["Applied opportunities", snapshot.career.applications.filter((item) => item.status === "Applied" || ["Assessment", "Interview", "Offer", "Rejected", "Withdrawn"].includes(item.status)).length], ["Projects completed", stats.projectsCompleted], ["Projects deployed", stats.projectsDeployed], ["Organisations explored", stats.organisationsExplored], ["PRs opened", stats.contributionsOpened], ["PRs merged", stats.contributionsMerged]];
    entries.forEach(([label, value]) => { const card = document.createElement("article"); card.className = "career-metric"; appendText(card, "strong", "", String(value)); appendText(card, "span", "", label); metrics.append(card); });
  }
  const current = document.getElementById("career-current-skills");
  if (current) { current.replaceChildren(); const items = snapshot.career.skills.filter((item) => ["Learning", "Practising", "Project Applied"].includes(item.status)); if (!items.length) appendText(current, "p", "career-empty", "No active skills yet. Start with the roadmap below."); items.slice(0, 6).forEach((item) => appendText(current, "p", "career-compact-row", `${item.name} · ${item.status}`)); }
  const deadlines = document.getElementById("career-upcoming");
  if (deadlines) { deadlines.replaceChildren(); if (!stats.upcomingDeadlines.length) appendText(deadlines, "p", "career-empty", "No upcoming application deadlines recorded."); stats.upcomingDeadlines.slice(0, 6).forEach((item) => appendText(deadlines, "p", "career-compact-row", `${item.company || item.programme} · ${item.deadline}`)); }
  const milestones = document.getElementById("career-milestones");
  if (milestones) { milestones.replaceChildren(); const recent = snapshot.career.milestones.slice().sort((a, b) => b.date.localeCompare(a.date)); if (!recent.length) appendText(milestones, "p", "career-empty", "Milestones appear here when recorded."); recent.slice(0, 6).forEach((item) => appendText(milestones, "p", "career-compact-row", `${item.date} · ${item.title}`)); }
}
function renderCareer() {
  renderCareerDashboard();
  renderSkillSuggestions();
  renderCareerCollection("skills", { category: document.getElementById("skills-category-filter")?.value || "" });
  renderCareerCollection("applications", { status: document.getElementById("applications-status-filter")?.value || "", sort: document.getElementById("applications-sort")?.value || "deadline-asc" });
  ["organisations", "contributions", "programmeApplications", "milestones", "weeklyReviews"].forEach((collection) => renderCareerCollection(collection));
  renderCareerCollection("projects", { category: document.getElementById("projects-category-filter")?.value || "", status: document.getElementById("projects-status-filter")?.value || "" });
  const groups = getCareerAnalytics();
  const skillStats = document.getElementById("skills-summary"); if (skillStats) skillStats.textContent = Object.entries(groups.skillsByStatus).map(([status, count]) => `${status}: ${count}`).join(" · ") || "No skills recorded";
  const appStats = document.getElementById("applications-summary"); if (appStats) appStats.textContent = ["Interested", "Preparing", "Applied", "Assessment", "Interview", "Offer", "Rejected", "Withdrawn"].map((status) => `${status}: ${groups.applicationsByStatus[status] || 0}`).join(" · ");
  renderPlatformEvidence();
  renderSemesterRecords();
}
function renderSemesterRecords() {
  const workspace = getActiveSemesterWorkspace();
  const configs = { milestones: ["semester-milestones-list", "date"], weeklyReviews: ["semester-weekly-reviews-list", "weekOf"] };
  for (const [collection, [hostId, dateField]] of Object.entries(configs)) {
    const host = document.getElementById(hostId); if (!host) continue;
    host.replaceChildren(); const records = (workspace[collection] || []).slice().sort((a, b) => String(b[dateField] || "").localeCompare(String(a[dateField] || "")));
    if (!records.length) { appendText(host, "p", "career-empty", collection === "milestones" ? "No Semester 4 milestones recorded yet." : "No Semester 4 weekly reviews recorded yet."); continue; }
    records.forEach((record) => {
      const article = document.createElement("article"); article.className = "career-card";
      appendText(article, "p", "eyebrow", `${workspace.name.toUpperCase()} · ${record[dateField] || "Date unavailable"}`);
      appendText(article, "h4", "", collection === "milestones" ? record.title : "Weekly review");
      const values = collection === "milestones" ? [record.category, record.notes, record.url] : [record.learned && `Learned: ${record.learned}`, record.built && `Built: ${record.built}`, record.contributed && `Contributed: ${record.contributed}`, record.applicationsCompleted && `Applications: ${record.applicationsCompleted}`, record.achievement && `Achievement: ${record.achievement}`, record.improvement && `Improve: ${record.improvement}`, record.nextPriority && `Next: ${record.nextPriority}`];
      values.filter(Boolean).forEach((value) => appendText(article, "p", "career-compact-row", value));
      const edit = appendText(article, "button", "career-cancel", "EDIT"); edit.type = "button"; edit.dataset.semesterEdit = collection; edit.dataset.id = record.id;
      const remove = appendText(article, "button", "career-cancel", "DELETE"); remove.type = "button"; remove.dataset.semesterDelete = collection; remove.dataset.id = record.id;
      host.append(article);
    });
  }
}
function handleSemesterRecordForm(event) {
  event.preventDefault(); const form = event.currentTarget, collection = form.dataset.semesterCollection;
  const values = Object.fromEntries(new FormData(form).entries()), status = form.querySelector(".career-form-status");
  try {
    const saved = form.dataset.editId ? updateSemesterRecord(collection, form.dataset.editId, values) : addSemesterRecord(collection, values);
    if (!saved) throw new Error("Could not save the semester record in local storage.");
    form.reset(); delete form.dataset.editId; form.querySelector("button[type='submit']").textContent = collection === "milestones" ? "SAVE SEMESTER MILESTONE" : "SAVE SEMESTER REVIEW";
    form.querySelector(".semester-cancel").hidden = true; if (status) status.textContent = "Semester record saved."; renderSemesterRecords();
  } catch (error) { if (status) status.textContent = error.message; }
}
function handleSemesterRecordAction(event) {
  const remove = event.target.closest("[data-semester-delete]");
  if (remove) { const collection = remove.dataset.semesterDelete; if (globalThis.confirm?.("Delete this semester record?")) { deleteSemesterRecord(collection, remove.dataset.id); renderSemesterRecords(); } return; }
  const edit = event.target.closest("[data-semester-edit]"); if (!edit) return;
  const collection = edit.dataset.semesterEdit, record = listSemesterRecords(collection).find((item) => item.id === edit.dataset.id), form = document.querySelector(`[data-semester-collection="${collection}"]`);
  if (!record || !form) return;
  Object.entries(record).forEach(([name, value]) => { const field = form.elements.namedItem(name); if (field && !["id", "createdAt", "updatedAt"].includes(name)) field.value = value ?? ""; });
  form.dataset.editId = record.id; form.querySelector("button[type='submit']").textContent = "UPDATE SEMESTER RECORD"; form.querySelector(".semester-cancel").hidden = false; form.scrollIntoView({ behavior: "smooth", block: "center" });
}
function renderPlatformEvidence() {
  const select = document.getElementById("platform-evidence-skill"), list = document.getElementById("platform-evidence-list");
  if (!select || !list) return;
  const selected = select.value;
  select.replaceChildren(); const option = document.createElement("option"); option.value = ""; option.textContent = "Choose a saved skill"; select.append(option);
  listCareerRecords("skills").forEach((skill) => { const item = document.createElement("option"); item.value = skill.id; item.textContent = skill.name; select.append(item); });
  if (listCareerRecords("skills").some((skill) => skill.id === selected)) select.value = selected;
  const signals = createPlatformEvidence({ github: githubProvider.readCache(), leetcode: leetcodeProvider.readCache(), codeforces: codeforcesProvider.readCache() });
  currentPlatformEvidenceSignals = signals; list.replaceChildren();
  if (!signals.length) { appendText(list, "p", "github-empty", "No cached platform evidence available. Provider data remains separate until you attach a signal."); return; }
  signals.forEach((signal, index) => { const article = document.createElement("article"); article.className = "platform-evidence-item"; appendText(article, "strong", "", signal.title); appendText(article, "span", "github-meta", `${signal.provider} · ${signal.detail}`); const button = appendText(article, "button", "github-refresh", "ATTACH AS EVIDENCE"); button.type = "button"; button.dataset.platformEvidence = String(index); list.append(article); });
}
function renderGitHubDiscovery(snapshot) {
  const data = snapshot?.data || {}, events = Array.isArray(data.events) ? data.events : [];
  currentGitHubPullRequests = collectGitHubPullRequests(events);
  currentGitHubRepositoryCandidates = (Array.isArray(data.repositories) ? data.repositories : []).filter((repo) => repo && repo.private !== true && repo.name);
  const summary = summarizeGitHubActivity(events);
  [["github-push-events", summary.pushEvents], ["github-commit-sample", summary.commits], ["github-authored-prs", summary.authoredPRs], ["github-merged-prs", summary.mergedPRs]].forEach(([id, value]) => setText(id, value == null ? "Unavailable" : String(value)));
  const prs = document.getElementById("github-pr-candidates");
  if (prs) {
    prs.replaceChildren();
    if (!currentGitHubPullRequests.length) appendText(prs, "p", "github-empty", "No authored pull requests identified in the returned public event sample.");
    currentGitHubPullRequests.forEach((candidate) => { const card = document.createElement("article"); card.className = "github-event"; const link = document.createElement("a"); link.href = candidate.url; link.target = "_blank"; link.rel = "noopener noreferrer"; link.textContent = candidate.title; card.append(link); appendText(card, "span", "github-meta", `${candidate.repository} · ${candidate.status}${candidate.dateOpened ? ` · ${formatGitHubDate(candidate.dateOpened)}` : ""}`); const exists = state.career.contributions.some((entry) => entry.prUrl === candidate.url); const button = appendText(card, "button", "github-refresh", exists ? "ALREADY RECORDED" : "CONFIRM & ADD TO OPEN SOURCE"); button.type = "button"; button.disabled = exists; button.dataset.confirmGithubPr = candidate.url; prs.append(card); });
  }
  const projects = document.getElementById("github-project-candidates");
  if (projects) {
    projects.replaceChildren();
    if (!currentGitHubRepositoryCandidates.length) appendText(projects, "p", "github-empty", "No public repositories available for review.");
    currentGitHubRepositoryCandidates.forEach((repo) => { const url = /^https:\/\/github\.com\//i.test(repo.html_url || "") ? repo.html_url : `https://github.com/${GITHUB_USERNAME}/${encodeURIComponent(repo.name)}`; const card = document.createElement("article"); card.className = "github-event"; const link = document.createElement("a"); link.href = url; link.target = "_blank"; link.rel = "noopener noreferrer"; link.textContent = repo.name; card.append(link); const stars = Number.isFinite(Number(repo.stargazers_count)) && repo.stargazers_count !== null ? `★ ${Number(repo.stargazers_count)}` : "Stars unavailable"; appendText(card, "span", "github-meta", [repo.language || "Language unavailable", stars, repo.updated_at ? formatGitHubDate(repo.updated_at) : "Update date unavailable"].join(" · ")); appendText(card, "p", "", repo.description || "No description provided."); const exists = state.career.projects.some((entry) => entry.githubUrl === url || entry.name.toLowerCase() === String(repo.name).toLowerCase()); const button = appendText(card, "button", "github-refresh", exists ? "ALREADY IN PORTFOLIO" : "ADD TO PORTFOLIO"); button.type = "button"; button.disabled = exists; button.dataset.confirmGithubProject = repo.name; projects.append(card); });
  }
}
function handlePlatformReview(event) {
  const evidenceButton = event.target.closest("[data-platform-evidence]");
  if (evidenceButton) { const status = document.getElementById("platform-evidence-status"); const skillId = document.getElementById("platform-evidence-skill")?.value; const signal = currentPlatformEvidenceSignals[Number(evidenceButton.dataset.platformEvidence)]; if (!skillId) { if (status) status.textContent = "Choose a saved skill before attaching evidence."; return; } if (attachPlatformEvidence(skillId, signal)) { if (status) status.textContent = "Evidence attached. Skill status and proficiency were not changed."; renderCareer(); } else if (status) status.textContent = "This evidence is already attached, or could not be saved."; return; }
  const prButton = event.target.closest("[data-confirm-github-pr]");
  if (prButton) { const item = currentGitHubPullRequests.find((candidate) => candidate.url === prButton.dataset.confirmGithubPr); if (!item || state.career.contributions.some((entry) => entry.prUrl === item.url)) return; const saved = addCareerRecord("contributions", { repository: item.repository, status: item.status, prTitle: item.title, dateOpened: item.dateOpened ? item.dateOpened.slice(0, 10) : "", dateMerged: item.dateMerged ? item.dateMerged.slice(0, 10) : "", prUrl: item.url }); if (saved) { renderCareer(); renderGitHub(githubProvider.readCache()); } return; }
  const projectButton = event.target.closest("[data-confirm-github-project]");
  if (projectButton) { const repo = currentGitHubRepositoryCandidates.find((candidate) => candidate.name === projectButton.dataset.confirmGithubProject); if (!repo) return; const url = /^https:\/\/github\.com\//i.test(repo.html_url || "") ? repo.html_url : `https://github.com/${GITHUB_USERNAME}/${encodeURIComponent(repo.name)}`; if (state.career.projects.some((entry) => entry.githubUrl === url || entry.name.toLowerCase() === String(repo.name).toLowerCase())) return; if (addCareerRecord("projects", { name: repo.name, description: repo.description || "", techStack: repo.language || "", githubUrl: url, status: "Planning" })) { renderCareer(); renderGitHub(githubProvider.readCache()); } }
}
function handleCareerForm(event) {
  event.preventDefault(); const form = event.currentTarget, collection = form.dataset.collection, values = Object.fromEntries(new FormData(form).entries());
  try {
    const saved = form.dataset.editId ? updateCareerRecord(collection, form.dataset.editId, values) : addCareerRecord(collection, values);
    if (!saved) throw new Error("Could not save this record in this browser's local storage.");
    form.reset(); delete form.dataset.editId;
    const submit = form.querySelector("button[type='submit']"); if (submit) submit.textContent = `SAVE ${collection.replace(/([A-Z])/g, " $1").toUpperCase()}`;
    const cancel = form.querySelector(".career-cancel"); if (cancel) cancel.hidden = true;
    const status = form.querySelector(".career-form-status"); if (status) status.textContent = "Career record saved.";
    renderCareer();
  } catch (error) { const status = form.querySelector(".career-form-status"); if (status) status.textContent = error.message; }
}
function handleCareerListAction(event) {
  const suggestion = event.target.closest("[data-skill-name]");
  if (suggestion) {
    try { if (!addCareerRecord("skills", { name: suggestion.dataset.skillName, category: suggestion.dataset.skillCategory, status: "Not Started" })) throw new Error("Could not save this skill in local storage."); renderCareer(); }
    catch (error) { const status = document.getElementById("skills-summary"); if (status) status.textContent = error.message; }
    return;
  }
  const button = event.target.closest("[data-career-action]"); if (!button) return;
  const { collection, id, careerAction } = button.dataset;
  if (careerAction === "delete") {
    if (!window.confirm("Delete this career record? This cannot be undone unless you have a backup.")) return;
    if (deleteCareerRecord(collection, id)) renderCareer();
    else setText("backup-status", "Could not delete the record from local storage.");
    return;
  }
  const record = state.career[collection].find((item) => item.id === id), form = document.getElementById(`career-form-${collection}`); if (!record || !form) return;
  form.dataset.editId = id;
  Object.entries(record).forEach(([name, value]) => { const field = form.elements.namedItem(name); if (field && !["id", "createdAt", "updatedAt"].includes(name)) field.value = value ?? ""; });
  const submit = form.querySelector("button[type='submit']"); if (submit) submit.textContent = "UPDATE RECORD";
  const cancel = form.querySelector(".career-cancel"); if (cancel) cancel.hidden = false;
  form.scrollIntoView({ behavior: "smooth", block: "center" });
}
function exportBackupFile() {
  const blob = new Blob([exportApplicationData()], { type: "application/json" }), url = URL.createObjectURL(blob), anchor = document.createElement("a");
  anchor.href = url; anchor.download = `semester4-command-center-${localDateKey()}.json`; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 0);
}
async function importBackupFile(event) {
  const input = event.currentTarget, file = input.files?.[0]; if (!file) return;
  const status = document.getElementById("backup-status");
  try {
    const serialized = await file.text();
    if (!window.confirm("Importing this backup will replace this browser's journal and career records. Provider caches are kept separately. Continue?")) { if (status) status.textContent = "Import cancelled; existing data was not changed."; return; }
    importApplicationData(serialized, { confirmed: true }); renderMetrics(); renderDailyForm(); renderEvents(); renderEventMetrics(); renderCareer(); renderCodeChef();
    if (status) status.textContent = "Backup imported successfully.";
  } catch (error) { if (status) status.textContent = error.message; }
  finally { input.value = ""; }
}

// ----- Daily record management -----
function getDailyRecord(dateKey = localDateKey()) {
  return getActiveSemesterWorkspace().days[dateKey] || null;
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
  const workspace = getActiveSemesterWorkspace();
  const previous = workspace.days[dateKey];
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

  const nextState = withActiveSemesterChanges({ days: { ...workspace.days, [dateKey]: record } });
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
  const days = getActiveSemesterWorkspace().days;
  const firstDate = hasActivity(days[referenceDateKey]) ? referenceDateKey : shiftDateKey(referenceDateKey, -1);
  let streak = 0;
  let cursor = firstDate;
  while (cursor && hasActivity(days[cursor])) {
    streak += 1;
    cursor = shiftDateKey(cursor, -1);
  }
  return streak;
}

function getManualDailyRecords() {
  return Object.entries(getActiveSemesterWorkspace().days)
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
  return getActiveSemesterWorkspace().events.filter((event) =>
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
  const workspace = getActiveSemesterWorkspace();
  const nextState = withActiveSemesterChanges({ events: [...workspace.events, item] });
  if (!journalStorage.save(nextState)) return false;
  state = nextState; return item.id;
}
function updateEvent(id, changes) {
  const workspace = getActiveSemesterWorkspace();
  const index = workspace.events.findIndex((event) => event.id === id);
  if (index < 0) return false;
  const item = { ...workspace.events[index], ...validateEvent({ ...workspace.events[index], ...changes }), id, updatedAt: new Date().toISOString() };
  const events = [...workspace.events]; events[index] = item;
  const nextState = withActiveSemesterChanges({ events }); if (!journalStorage.save(nextState)) return false; state = nextState; return true;
}
function deleteEvent(id) {
  const workspace = getActiveSemesterWorkspace();
  const events = workspace.events.filter((event) => event.id !== id);
  const nextState = withActiveSemesterChanges({ events });
  if (events.length === workspace.events.length || !journalStorage.save(nextState)) return false;
  state = nextState; return true;
}
function getEventHistory({ category = "", status = "", sort = "asc", referenceDate = localDateKey() } = {}) {
  return getActiveSemesterWorkspace().events.filter((event) => (!category || event.category === category) && (!status || event.status === status))
    .slice().sort((a, b) => (a.startDate || "").localeCompare(b.startDate || "") * (sort === "desc" ? -1 : 1))
    .map((event) => ({ ...event, period: (event.endDate || event.startDate) < referenceDate ? "past" : "upcoming" }));
}
function getEventStatistics(referenceDate = localDateKey()) {
  const events = getActiveSemesterWorkspace().events, attended = events.filter((event) => event.status === "Participated");
  return { total: events.length, attended: attended.length, upcoming: events.filter((event) => (event.endDate || event.startDate) >= referenceDate && event.status !== "Not Attended").length,
    hackathons: attended.filter((event) => event.category === "Hackathon").length, projects: events.filter((event) => String(event.projectName || event.project || "").trim()).length,
    wins: events.filter((event) => ["Winner", "Runner-up"].includes(event.outcome) || String(event.achievements || "").trim()).length };
}

// Receives manual daily records as input; verified external data can be added as another source later.
function calculateStatistics(manualRecords, referenceDateKey = localDateKey()) {
  const workspace = getActiveSemesterWorkspace();
  const goals = workspace.goals;
  const totals = { ...workspace.legacyTotals };
  const weekly = createPeriodTotals();
  const monthly = createPeriodTotals();
  const weekStart = getWeekStart(referenceDateKey);
  const monthStart = `${referenceDateKey.slice(0, 7)}-01`;
  let loggedEvents = 0;
  let activeDays = 0;
  const recentDays = [];
  const eventsByDate = new Map();
  workspace.events.forEach((event) => {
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
  const datedEvents = workspace.events.filter((event) => isValidDateKey(event.date) && event.date <= referenceDateKey).length;
  totals.events = Math.max(totals.events, workspace.legacyTotals.events + datedEvents);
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
      dsa: { current: totals.dsa, target: goals.dsa, percentage: Math.min((totals.dsa / goals.dsa) * 100, 100) },
      openSource: { current: totals.openSource, target: goals.openSource, percentage: Math.min((totals.openSource / goals.openSource) * 100, 100) },
      codeforcesContests: { current: null, target: goals.codeforcesContests, percentage: null },
      codechefContests: { current: null, target: goals.codechefContests, percentage: null }
    }
  };
}

function getStatistics(referenceDateKey = localDateKey()) {
  return calculateStatistics(getManualDailyRecords(), referenceDateKey);
}

function getSemesterDay(date = new Date()) {
  const todayKey = localDateKey(date);
  const daysApart = calendarOrdinal(todayKey) - calendarOrdinal(getActiveSemesterWorkspace().startDate);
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
  const workspace = getActiveSemesterWorkspace();
  setText("hero-date", now.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }).toUpperCase());
  setText("today-label", `TODAY / ${formatDate(localDateKey(), { weekday: "long", month: "long", day: "numeric" })}`);
  setText("day-counter", String(getSemesterDay()).padStart(2, "0"));
  setText("semester-workspace-name", `${workspace.name.toUpperCase()} DAY`);
  setText("semester-start-label", `SINCE ${formatDate(workspace.startDate).toUpperCase()}`);
}

function renderMetrics() {
  const statistics = getStatistics();
  setText("streak-count", statistics.currentStreak);
  setText("dsa-total", statistics.totals.dsa);
  setText("oss-total", statistics.totals.openSource);
  setText("cf-total", statistics.totals.codeforces);
  setText("cc-total", statistics.totals.codechef);
  setText("event-total", statistics.totals.events);
  const goals = getActiveSemesterWorkspace().goals;
  setText("dsa-goal-label", `DSA / ${goals.dsa}`);
  setText("oss-goal-label", `OPEN SOURCE / ${goals.openSource}`);
  setMeter("dsa-meter", statistics.totals.dsa, goals.dsa);
  setMeter("oss-meter", statistics.totals.openSource, goals.openSource);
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
function collectGitHubPullRequests(events, username = GITHUB_USERNAME) {
  const found = new Map();
  (Array.isArray(events) ? events : []).filter((event) => event?.type === "PullRequestEvent" && event.public !== false).forEach((event) => {
    const pr = event?.payload?.pull_request;
    if (!pr || String(pr.user?.login || "").toLowerCase() !== String(username).toLowerCase()) return;
    const repo = event?.repo?.name || "";
    const url = typeof pr.html_url === "string" && /^https:\/\/github\.com\//i.test(pr.html_url) ? pr.html_url : "";
    const number = pr.number ?? event?.payload?.number;
    const link = url || (repo && number ? `https://github.com/${repo}/pull/${encodeURIComponent(number)}` : "");
    if (!link) return;
    const mergedAt = typeof pr.merged_at === "string" && pr.merged_at ? pr.merged_at : null;
    const state = mergedAt ? "Merged" : (pr.state === "closed" || event.payload?.action === "closed" ? "Closed" : "PR Opened");
    const candidate = { url: link, repository: repo, title: pr.title || "Pull request title unavailable", dateOpened: pr.created_at || event.created_at || "", dateMerged: mergedAt || "", status: state };
    const previous = found.get(link);
    if (!previous || (!previous.dateMerged && candidate.dateMerged)) found.set(link, candidate);
  });
  return Array.from(found.values());
}
function summarizeGitHubActivity(events, username = GITHUB_USERNAME) {
  const list = Array.isArray(events) ? events : [];
  const authored = collectGitHubPullRequests(list, username);
  const pushes = list.filter((event) => event?.type === "PushEvent" && event.public !== false && (!event.actor?.login || event.actor.login.toLowerCase() === username.toLowerCase()));
  const shas = new Set(); let commitCount = 0; let hasCommitLists = false;
  pushes.forEach((event) => { if (!Array.isArray(event.payload?.commits)) return; hasCommitLists = true; event.payload.commits.forEach((commit) => { const sha = commit?.sha; if (sha) shas.add(sha); else commitCount++; }); });
  return { pushEvents: pushes.length, commits: hasCommitLists ? (shas.size + commitCount) : null, authoredPRs: authored.length, mergedPRs: authored.filter((pr) => Boolean(pr.dateMerged)).length };
}
function createPlatformEvidence({ github, leetcode, codeforces } = {}) {
  const signals = [];
  const gh = github?.data || {};
  (Array.isArray(gh.repositories) ? gh.repositories : []).filter((repo) => repo && repo.private !== true).forEach((repo) => signals.push({ provider: "GitHub", title: repo.full_name || repo.name || "Public repository", detail: [repo.language, Number.isFinite(Number(repo.stargazers_count)) ? `${Number(repo.stargazers_count)} stars` : ""].filter(Boolean).join(" · ") || "Public repository metadata", url: /^https:\/\/github\.com\//i.test(repo.html_url || "") ? repo.html_url : "" }));
  collectGitHubPullRequests(gh.events).forEach((pr) => signals.push({ provider: "GitHub", title: pr.title, detail: `${pr.repository} · ${pr.status}`, url: pr.url }));
  const lc = leetcode?.data || {}, stats = lc.stats || {}, contest = lc.contest || {};
  if (stats.totalSolved != null) signals.push({ provider: "LeetCode · unofficial public GraphQL via CORS relay", title: `${stats.totalSolved} problems solved`, detail: "Public profile statistics; undocumented source", url: lc.profileUrl || "https://leetcode.com/u/ananyaf07/" });
  if (contest.rating != null) signals.push({ provider: "LeetCode · unofficial public GraphQL via CORS relay", title: `Contest rating ${contest.rating}`, detail: contest.globalRanking == null ? "Global ranking unavailable" : `Global rank ${contest.globalRanking}`, url: lc.profileUrl || "https://leetcode.com/u/ananyaf07/" });
  const cf = codeforces?.data || {};
  if (cf.uniqueSolved != null) signals.push({ provider: "Codeforces · official public API", title: `${cf.uniqueSolved} unique solved problems`, detail: "Calculated from latest 1,000 submissions only", url: cf.profileUrl || `https://codeforces.com/profile/${encodeURIComponent(cf.username || CODEFORCES_USERNAME)}` });
  (Array.isArray(cf.recentSolved) ? cf.recentSolved.slice(0, 10) : []).forEach((problem) => signals.push({ provider: "Codeforces · official public API", title: `${problem.index || ""} ${problem.name || "Accepted problem"}`.trim(), detail: problem.rating == null ? "Recent accepted submission · rating unavailable" : `Recent accepted submission · rating ${problem.rating}`, url: problem.contestId && problem.index ? `https://codeforces.com/contest/${encodeURIComponent(problem.contestId)}/problem/${encodeURIComponent(problem.index)}` : "" }));
  return signals;
}
function attachPlatformEvidence(skillId, signal) {
  const skill = listCareerRecords("skills").find((item) => item.id === skillId);
  if (!skill || !signal) return false;
  const line = `${signal.provider}: ${signal.title}${signal.url ? ` — ${signal.url}` : ""}`;
  const entries = String(skill.evidence || "").split(/\r?\n/).filter(Boolean);
  if (entries.includes(line)) return false;
  return Boolean(updateCareerRecord("skills", skillId, { evidence: [...entries, line].join("\n") }));
}
function providerStatusMessage(name, snapshot) {
  if (snapshot?.error) return `${snapshot.error}${/[.!?]$/.test(snapshot.error) ? "" : "."}${snapshot.data ? ` Showing cached data from ${snapshot.fetchedAt ? new Date(snapshot.fetchedAt).toLocaleString() : "the last successful sync"}.` : " No cached data is available."}`;
  if (snapshot?.cached) return `Showing cached ${name} data${snapshot.fetchedAt ? ` from ${new Date(snapshot.fetchedAt).toLocaleString()}` : ""}.`;
  return `${name} data synced successfully.`;
}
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
  renderGitHubDiscovery(snapshot);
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
  if (status) status.textContent = providerStatusMessage("GitHub", snapshot);
  renderCareer();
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
  if (status) status.textContent = providerStatusMessage("LeetCode", snapshot);
  renderCareer();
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
  if (status) status.textContent = providerStatusMessage("Codeforces", snapshot);
  renderCareer();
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
  createPublicProvider, describeGitHubEvent, collectGitHubPullRequests, summarizeGitHubActivity, createPlatformEvidence, attachPlatformEvidence, providerStatusMessage, githubCacheKey: GITHUB_CACHE_KEY
  ,createCachedProvider, createLeetCodeProvider, normalizeLeetCodeResponse,
  leetcodeCacheKey: LEETCODE_CACHE_KEY,
  createCodeforcesProvider, normalizeCodeforcesData, requestCodeforcesJsonp, codeforcesCacheKey: CODEFORCES_CACHE_KEY,
  createCodeChefProvider, normalizeCodeChefStats, createCodeChefManualStore,
  codechefManualKey: CODECHEF_MANUAL_KEY, codechefPublicCacheKey: CODECHEF_PUBLIC_CACHE_KEY,
  careerCollections: CAREER_COLLECTIONS.slice(), normalizeCareerInput,
  addCareerRecord, updateCareerRecord, deleteCareerRecord, listCareerRecords, getCareerAnalytics,
  skillStarterCatalog: SKILL_STARTER_CATALOG,
  exportApplicationData, importApplicationData, storageKey: STORAGE_KEY, dataVersion: DATA_VERSION
  ,activeSemesterId: ACTIVE_SEMESTER_ID, getCurrentSemesterSnapshot, addSemesterRecord, updateSemesterRecord, deleteSemesterRecord, listSemesterRecords, updateSemesterGoals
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
  document.addEventListener?.("click", handlePlatformReview);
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
  if (document.getElementById("career-metrics")) {
    renderCareer();
    document.querySelectorAll(".career-form:not([data-semester-collection])").forEach((form) => form.addEventListener("submit", handleCareerForm));
    document.querySelectorAll(".career-cancel:not(.semester-cancel)").forEach((button) => button.addEventListener("click", () => { const form = button.closest("form"); form.reset(); delete form.dataset.editId; button.hidden = true; const submit = form.querySelector("button[type='submit']"); if (submit) submit.textContent = `SAVE ${form.dataset.collection.replace(/([A-Z])/g, " $1").toUpperCase()}`; }));
    document.querySelectorAll(".semester-cancel").forEach((button) => button.addEventListener("click", () => { const form = button.closest("form"); form.reset(); delete form.dataset.editId; button.hidden = true; const collection = form.dataset.semesterCollection; form.querySelector("button[type='submit']").textContent = collection === "milestones" ? "SAVE SEMESTER MILESTONE" : "SAVE SEMESTER REVIEW"; }));
    document.addEventListener("click", handleCareerListAction);
    document.addEventListener("click", handleSemesterRecordAction);
    document.querySelectorAll("[data-semester-collection]").forEach((form) => form.addEventListener("submit", handleSemesterRecordForm));
    document.getElementById("platform-evidence-skill")?.addEventListener("change", () => { const status = document.getElementById("platform-evidence-status"); if (status) status.textContent = ""; });
    ["skills-category-filter", "projects-category-filter", "projects-status-filter"].forEach((id) => document.getElementById(id)?.addEventListener("change", renderCareer));
    ["applications-status-filter", "applications-sort"].forEach((id) => document.getElementById(id)?.addEventListener("change", renderCareer));
    document.getElementById("backup-export")?.addEventListener("click", exportBackupFile);
    document.getElementById("backup-import")?.addEventListener("change", importBackupFile);
  }
  document.getElementById("daily-form")?.addEventListener("submit", handleDailySave);
  document.getElementById("event-form")?.addEventListener("submit", handleEventSave);
  ["filter-category","filter-status","filter-sort"].forEach((id)=>document.getElementById(id)?.addEventListener("change",renderEvents));
}

initializeApp();
