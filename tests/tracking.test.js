const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const appSource = fs.readFileSync(path.join(__dirname, "..", "script.js"), "utf8");

function createHarness(existingStorage = new Map()) {
  const storage = existingStorage;
  const context = {
    localStorage: {
      getItem(key) { return storage.has(key) ? storage.get(key) : null; },
      setItem(key, value) { storage.set(key, String(value)); }
    },
    document: { getElementById() { return null; } },
    console,
    Date,
    Math,
    JSON,
    Object,
    Array,
    String,
    Number,
    RegExp,
    Error,
    URLSearchParams,
    setTimeout,
    clearTimeout
  };
  vm.createContext(context);
  vm.runInContext(appSource, context, { filename: "script.js" });
  return { api: context.Semester4Journal, storage, context };
}

function entry({ dsa = 0, openSource = 0, codeforces = 0, codechef = 0, events = 0, checkins = {}, reflection = {} } = {}) {
  return {
    checkins,
    output: { dsa, openSource, codeforces, codechef, events },
    reflection
  };
}

test("A. First save creates a date-keyed daily record", () => {
  const { api } = createHarness();
  assert.equal(api.saveDailyRecord("2026-12-25", entry({ dsa: 3, checkins: { dsa: true } })), true);
  const record = api.getDailyRecord("2026-12-25");
  assert.equal(record.date, "2026-12-25");
  assert.equal(record.output.dsa, 3);
  assert.equal(record.activity.dsa, true);
});

test("B. Saving again on the same date does not make a duplicate", () => {
  const { api } = createHarness();
  api.saveDailyRecord("2026-12-25", entry({ dsa: 3 }));
  api.saveDailyRecord("2026-12-25", entry({ dsa: 3 }));
  const snapshot = api.getStateSnapshot();
  assert.equal(Object.keys(snapshot.days).length, 1);
  assert.equal(api.getStatistics().totals.dsa, 3);
});

test("C. Editing today's output replaces it instead of adding it", () => {
  const { api } = createHarness();
  api.saveDailyRecord("2026-12-25", entry({ dsa: 3 }));
  api.saveDailyRecord("2026-12-25", entry({ dsa: 5 }));
  assert.equal(api.getStatistics().totals.dsa, 5);
});

test("D. Refresh/reload reads the saved record from localStorage", () => {
  const firstPage = createHarness();
  firstPage.api.saveDailyRecord("2026-12-25", entry({ codeforces: 4 }));
  const refreshedPage = createHarness(firstPage.storage);
  assert.equal(refreshedPage.api.getDailyRecord("2026-12-25").output.codeforces, 4);
});

test("E and F. Daily reflection and every check-in restore into today's form", () => {
  const { api } = createHarness();
  api.saveDailyRecord("2026-12-25", entry({
    checkins: { dsa: true, openSource: true, codeforces: false, codechef: true, college: true, event: false },
    reflection: { win: "Shipped a fix", challenge: "Lost focus", priority: "Review graphs" }
  }));

  const checkboxes = ["dsa", "openSource", "codeforces", "codechef", "college", "event"]
    .map((value) => ({ value, checked: false }));
  const fields = Object.fromEntries(["dsa", "openSource", "codeforces", "codechef", "events", "win", "challenge", "priority"]
    .map((name) => [name, { value: "" }]));
  const form = {
    querySelectorAll() { return checkboxes; },
    elements: { namedItem(name) { return fields[name]; } }
  };

  api.restoreDailyForm(form, api.getDailyRecord("2026-12-25"));
  assert.deepEqual(checkboxes.map((box) => box.checked), [true, true, false, true, true, false]);
  assert.equal(fields.win.value, "Shipped a fix");
  assert.equal(fields.challenge.value, "Lost focus");
  assert.equal(fields.priority.value, "Review graphs");
});

test("G. Streak counts one for each consecutive active calendar date", () => {
  const { api } = createHarness();
  api.saveDailyRecord("2026-12-25", entry({ checkins: { college: true } }));
  api.saveDailyRecord("2026-12-26", entry({ dsa: 1 }));
  api.saveDailyRecord("2026-12-27", entry({ reflection: { win: "Made progress" } }));
  assert.equal(api.getCurrentStreak("2026-12-27"), 3);
});

test("H. A missed calendar date breaks the streak", () => {
  const { api } = createHarness();
  api.saveDailyRecord("2026-12-25", entry({ dsa: 1 }));
  api.saveDailyRecord("2026-12-27", entry({ dsa: 1 }));
  assert.equal(api.getCurrentStreak("2026-12-27"), 1);
});

test("I. Dashboard totals derive from multiple daily records", () => {
  const { api } = createHarness();
  api.saveDailyRecord("2026-12-25", entry({ dsa: 3, openSource: 1, codeforces: 2, events: 1 }));
  api.saveDailyRecord("2026-12-26", entry({ dsa: 5, openSource: 2, codechef: 4, events: 1 }));
  assert.deepEqual({ ...api.getStatistics().totals }, {
    dsa: 8, openSource: 3, codeforces: 2, codechef: 4, events: 2
  });
});

test("Previous aggregate totals are preserved during migration", () => {
  const previous = new Map([["semester4Data", JSON.stringify({ dsa: 12, openSource: 2, codeforces: 5, codechef: 3, events: 1 })]]);
  const { api } = createHarness(previous);
  assert.deepEqual({ ...api.getStatistics().totals }, {
    dsa: 12, openSource: 2, codeforces: 5, codechef: 3, events: 1
  });
  assert.equal(api.getCurrentStreak("2026-12-25"), 0);
});

test("Date keys use local calendar components and reject invalid dates", () => {
  const { api } = createHarness();
  const localMorning = new Date(2026, 11, 25, 0, 15);
  assert.equal(api.dateUtils.localDateKey(localMorning), "2026-12-25");
  assert.equal(api.dateUtils.shiftDateKey("2026-12-25", 1), "2026-12-26");
  assert.equal(api.dateUtils.isValidDateKey("2026-02-30"), false);
});

test("Weekly and monthly analytics use local calendar ranges and count active dates", () => {
  const { api } = createHarness();
  api.saveDailyRecord("2026-11-30", entry({ dsa: 40, openSource: 4 }));
  api.saveDailyRecord("2026-12-02", entry({ dsa: 2, codechef: 1, checkins: { college: true } }));
  api.saveDailyRecord("2026-12-07", entry({ dsa: 3, openSource: 1, codeforces: 2, codechef: 4, events: 1, checkins: { dsa: true } }));
  api.saveDailyRecord("2026-12-08", entry());
  api.saveDailyRecord("2026-12-09", entry({ dsa: 5, openSource: 2, codeforces: 1, codechef: 2, events: 2, reflection: { win: "Finished a draft" } }));

  const stats = api.getStatistics("2026-12-09");
  assert.deepEqual({ ...stats.weekly }, {
    dsa: 8, openSource: 3, codeforces: 3, codechef: 6, events: 3, activeDays: 2
  });
  assert.deepEqual({ ...stats.monthly }, {
    dsa: 10, openSource: 3, codeforces: 3, codechef: 7, events: 3, activeDays: 3
  });
  assert.equal(stats.currentStreak, 1);
  assert.deepEqual({ ...stats.dateRanges }, {
    weekStart: "2026-12-07", endDate: "2026-12-09", monthStart: "2026-12-01"
  });
});

test("Activity history is newest-first, includes saved inactive days, and omits calendar gaps", () => {
  const { api } = createHarness();
  api.saveDailyRecord("2026-12-01", entry({ dsa: 1 }));
  api.saveDailyRecord("2026-12-03", entry());
  const history = api.getStatistics("2026-12-03").recentDays;
  assert.deepEqual(Array.from(history, (day) => day.date), ["2026-12-03", "2026-12-01"]);
  assert.equal(history[0].active, false);
  assert.equal(history[1].active, true);
});

test("Goal progress uses matching manual units and does not turn problem counts into contests", () => {
  const { api } = createHarness();
  api.saveDailyRecord("2026-12-25", entry({ dsa: 450, openSource: 12, codeforces: 20, codechef: 20 }));
  const progress = api.getStatistics("2026-12-25").goalProgress;
  assert.equal(progress.dsa.percentage, 100);
  assert.equal(progress.openSource.percentage, 100);
  assert.equal(progress.codeforcesContests.current, null);
  assert.equal(progress.codeforcesContests.percentage, null);
  assert.equal(progress.codechefContests.percentage, null);
});

test("Events support add, edit, delete, filtering, sorting, classification, and reload", () => {
  const { api, storage } = createHarness();
  api.saveDailyRecord("2026-12-25", entry({ dsa: 9 }));
  const a = api.addEvent({ name:"Build night", category:"Hackathon", status:"Participated", startDate:"2026-12-20", endDate:"2026-12-21", projectName:"Orbit", outcome:"Winner" });
  const b = api.addEvent({ name:"Future meetup", category:"Meetup", status:"Registered", startDate:"2026-12-30" });
  assert.ok(a); assert.ok(b);
  assert.equal(api.getEventHistory({category:"Meetup"}).length,1);
  assert.deepEqual(Array.from(api.getEventHistory({sort:"desc"}), e=>e.id),[b,a]);
  assert.deepEqual(Array.from(api.getEventHistory({referenceDate:"2026-12-25"}),e=>e.period),["past","upcoming"]);
  assert.equal(api.getEventStatistics("2026-12-25").attended,1);
  assert.equal(api.getEventStatistics("2026-12-25").upcoming,1);
  assert.equal(api.getEventStatistics("2026-12-25").hackathons,1);
  assert.equal(api.getEventStatistics("2026-12-25").projects,1);
  assert.equal(api.getEventStatistics("2026-12-25").wins,1);
  api.updateEvent(a,{name:"Build weekend", status:"Registered"});
  assert.equal(api.getStateSnapshot().events.length,2);
  assert.equal(api.getStateSnapshot().events[0].name,"Build weekend");
  const refreshed=createHarness(storage);
  assert.equal(refreshed.api.getStateSnapshot().events.length,2);
  assert.equal(refreshed.api.getDailyRecord("2026-12-25").output.dsa,9);
  assert.equal(refreshed.api.deleteEvent(a),true);
  assert.equal(refreshed.api.getStateSnapshot().events.length,1);
  assert.equal(refreshed.api.getDailyRecord("2026-12-25").output.dsa,9);
});

test("Event validation rejects missing names, invalid categories, and invalid date ranges", () => {
  const { api } = createHarness();
  assert.throws(()=>api.addEvent({category:"Other",status:"Interested",startDate:"2026-12-30"}),/name/);
  assert.throws(()=>api.addEvent({name:"Bad",category:"Nope",status:"Interested",startDate:"2026-12-30"}),/category/);
  assert.throws(()=>api.addEvent({name:"Bad",category:"Other",status:"Interested",startDate:"2026-02-30"}),/start date/);
  assert.throws(()=>api.addEvent({name:"Bad",category:"Other",status:"Interested",startDate:"2026-12-30",endDate:"2026-12-29"}),/End date/);
});

test("Event records remain separate from legacy totals and daily event totals",()=>{
  const seed=new Map([["semester4Data",JSON.stringify({events:4,dsa:7})]]);const {api}=createHarness(seed);
  api.addEvent({name:"Registered only",category:"GDG",status:"Registered",startDate:"2027-01-02"});
  assert.equal(api.getStatistics("2026-12-25").totals.dsa,7);
  assert.equal(api.getStatistics("2026-12-25").totals.events,4);
  assert.equal(api.getEventStatistics("2026-12-25").attended,0);
});

function mockResponse(status, body, etag = '"v1"', extraHeaders = {}) {
  const headers = { ETag: etag, ...extraHeaders };
  return { status, ok: status >= 200 && status < 300, headers: { get(name) { return headers[name] ?? headers[name.toLowerCase()] ?? null; } }, async json() { return body; } };
}
function providerHarness(fetchImpl, seed = new Map()) {
  const { api, storage } = createHarness(seed);
  return { api, storage, provider: api.createPublicProvider({ username: "ananyaf07-bit", storage: {
    getItem(key) { return storage.has(key) ? storage.get(key) : null; },
    setItem(key, value) { storage.set(key, String(value)); }
  }, fetchImpl, now: () => new Date().toISOString() }) };
}
function successfulFetch(calls = []) {
  return async (url, options) => {
    calls.push({ url, options });
    if (url.includes("/repos?")) return mockResponse(200, [{ name: "journal", private: false }]);
    if (url.includes("/events/public?")) return mockResponse(200, [{ type: "PushEvent" }]);
    return mockResponse(200, { login: "ananyaf07-bit", public_repos: 1, followers: 2, following: 3 });
  };
}

test("GitHub provider retrieves profile, repositories, and public activity with API headers", async () => {
  const calls = [];
  const { provider } = providerHarness(successfulFetch(calls));
  const result = await provider.sync();
  assert.equal(result.data.profile.login, "ananyaf07-bit");
  assert.equal(result.data.repositories[0].name, "journal");
  assert.equal(result.data.events[0].type, "PushEvent");
  assert.equal(calls.length, 3);
  assert.ok(calls[0].options.headers.Accept.includes("application/vnd.github+json"));
  assert.equal(calls[0].options.headers["X-GitHub-Api-Version"], "2022-11-28");
  assert.ok(calls.some((call) => call.url.includes("/repos?sort=updated&per_page=10")));
  assert.ok(calls.some((call) => call.url.includes("/events/public?per_page=30")));
});

test("GitHub provider accepts an empty repository list", async () => {
  const { provider } = providerHarness(async (url) => url.includes("/repos?") ? mockResponse(200, []) : url.includes("/events/") ? mockResponse(200, []) : mockResponse(200, {}));
  assert.deepEqual(Array.from((await provider.sync()).data.repositories), []);
});

test("GitHub provider tolerates missing API fields", async () => {
  const { provider } = providerHarness(async (url) => url.includes("/repos?") ? mockResponse(200, [{ name: "sparse" }]) : mockResponse(200, {}));
  const result = await provider.sync();
  assert.equal(result.data.profile.public_repos, undefined);
  assert.equal(result.data.repositories[0].description, undefined);
});

test("GitHub provider reports network failure", async () => {
  const { provider } = providerHarness(async () => { throw new Error("offline"); });
  assert.match((await provider.sync()).error, /offline/);
});

test("GitHub requests run concurrently and a rate limit returns one cached state without overwriting storage", async () => {
  const first = providerHarness(successfulFetch());
  first.api.saveDailyRecord("2026-12-25", entry({ dsa: 12, events: 2 }));
  first.api.addEvent({ name: "Unchanged event", category: "Meetup", status: "Registered", startDate: "2026-12-30" });
  first.storage.set("semester4Data", JSON.stringify({ dsa: 9, openSource: 3, codeforces: 1, codechef: 2, events: 4 }));
  await first.provider.sync();
  const cacheBefore = first.storage.get(first.api.githubCacheKey);
  const journalBefore = first.storage.get("semester4Journal.v1");
  const legacyBefore = first.storage.get("semester4Data");
  let calls = 0;
  const started = new Set();
  const { provider } = providerHarness(async (url) => {
    calls++;
    started.add(url.includes("/repos?") ? "repos" : url.includes("/events/") ? "events" : "profile");
    return mockResponse(429, { message: "API rate limit exceeded" }, null, { "X-RateLimit-Remaining": "0", "Retry-After": "60" });
  }, first.storage);
  const result = await provider.sync({ force: true });
  assert.equal(calls, 3);
  assert.deepEqual(Array.from(started).sort(), ["events", "profile", "repos"]);
  assert.equal(result.rateLimited, true);
  assert.equal(result.error, "GitHub refresh was rate-limited. Try again in 60 seconds.");
  assert.equal(result.cached, true);
  assert.equal(result.data.profile.login, "ananyaf07-bit");
  assert.equal(first.storage.get(first.api.githubCacheKey), cacheBefore);
  assert.equal(first.storage.get("semester4Journal.v1"), journalBefore);
  assert.equal(first.storage.get("semester4Data"), legacyBefore);
  assert.equal(first.api.getDailyRecord("2026-12-25").output.dsa, 12);
  assert.equal(first.api.getStateSnapshot().events[0].name, "Unchanged event");
});

test("GitHub recognizes a 403 rate limit from GitHub response headers", async () => {
  const { provider } = providerHarness(async () => mockResponse(403, { message: "Forbidden" }, null, { "X-RateLimit-Remaining": "0", "X-RateLimit-Reset": "1800000000" }));
  const result = await provider.sync();
  assert.equal(result.rateLimited, true);
  assert.match(result.error, /rate-limited/);
});

test("GitHub provider falls back to cached data after a failed request", async () => {
  const first = providerHarness(successfulFetch());
  await first.provider.sync();
  const second = providerHarness(async () => { throw new Error("offline"); }, first.storage);
  const result = await second.provider.sync({ force: true });
  assert.equal(result.cached, true);
  assert.equal(result.data.profile.login, "ananyaf07-bit");
  assert.match(result.error, /offline/);
});

test("Manual GitHub refresh bypasses the freshness window", async () => {
  let calls = 0;
  const { provider } = providerHarness(async (url) => { calls++; return url.includes("/repos?") ? mockResponse(200, []) : url.includes("/events/") ? mockResponse(200, []) : mockResponse(200, {}); });
  await provider.sync();
  assert.equal(calls, 3);
  await provider.sync();
  assert.equal(calls, 3);
  await provider.sync({ force: true });
  assert.equal(calls, 6);
});

test("GitHub cache and sync preserve daily entries and event records", async () => {
  const { api, storage, provider } = providerHarness(successfulFetch());
  api.saveDailyRecord("2026-12-25", entry({ dsa: 7, openSource: 2, events: 1 }));
  api.addEvent({ name: "Kept event", category: "Meetup", status: "Registered", startDate: "2026-12-30" });
  const before = api.getStateSnapshot();
  await provider.sync();
  assert.equal(storage.has(api.githubCacheKey), true);
  assert.deepEqual({ ...api.getStatistics("2026-12-25").totals }, { dsa: 7, openSource: 2, codeforces: 0, codechef: 0, events: 1 });
  assert.equal(api.getStateSnapshot().events[0].name, before.events[0].name);
});

test("GitHub provider identifies an invalid username", async () => {
  const { provider } = providerHarness(async () => mockResponse(404, {}));
  assert.match((await provider.sync()).error, /username was not found/i);
});

function leetcodePayload({ stats = true, contest = true } = {}) {
  return { data: {
    matchedUser: { username: "ananyaf07", submitStats: stats ? {
      acSubmissionNum: [
        { difficulty: "All", count: 120, submissions: 150 },
        { difficulty: "Easy", count: 35, submissions: 45 },
        { difficulty: "Medium", count: 65, submissions: 80 },
        { difficulty: "Hard", count: 20, submissions: 25 }
      ],
      totalSubmissionNum: [{ difficulty: "All", count: 100, submissions: 200 }]
    } : undefined },
    userContestRanking: contest ? { rating: 1520.5, globalRanking: 45678 } : null
  } };
}
function leetcodeResponse(status, body, headers = {}) {
  return { status, ok: status >= 200 && status < 300, headers: { get(name) { return headers[name] || null; } }, async json() { return body; } };
}
function leetcodeProviderHarness(fetchImpl, seed = new Map()) {
  const { api, storage } = createHarness(seed);
  const provider = api.createLeetCodeProvider({ username: "ananyaf07", storage: {
    getItem(key) { return storage.has(key) ? storage.get(key) : null; },
    setItem(key, value) { storage.set(key, String(value)); }
  }, fetchImpl, now: () => new Date().toISOString() });
  return { api, storage, provider };
}
function successfulLeetCodeFetch(calls = []) {
  return async (url, options) => {
    calls.push({ url, options });
    return leetcodeResponse(200, leetcodePayload());
  };
}

test("LeetCode retrieves public profile stats without credentials or submission-history queries", async () => {
  const calls = [];
  const { provider } = leetcodeProviderHarness(successfulLeetCodeFetch(calls));
  const result = await provider.sync();
  assert.equal(result.data.username, "ananyaf07");
  assert.equal(result.data.profileUrl, "https://leetcode.com/u/ananyaf07/");
  assert.deepEqual({ ...result.data.stats }, { totalSolved: 120, easy: 35, medium: 65, hard: 20, totalSubmissions: 200, acceptanceRate: 75 });
  assert.equal(result.data.contest.rating, 1520.5);
  assert.equal(result.data.contest.globalRanking, 45678);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].url.startsWith("https://proxy.cors.dev/https://leetcode.com/graphql?"));
  assert.doesNotMatch(new URL(calls[0].url).searchParams.get("query"), /recentAcSubmissionList/);
  assert.equal(calls[0].options.method, "GET");
  assert.equal(calls[0].options.credentials, "omit");
  assert.equal(calls[0].options.headers.Cookie, undefined);
});

test("LeetCode missing fields remain unavailable instead of becoming zero", async () => {
  const { provider } = leetcodeProviderHarness(async (url) => {
    return leetcodeResponse(200, { data: { matchedUser: { username: "ananyaf07" }, userContestRanking: null } });
  });
  const result = await provider.sync();
  assert.equal(result.data.stats.totalSolved, null);
  assert.equal(result.data.stats.easy, null);
  assert.equal(result.data.stats.totalSubmissions, null);
  assert.equal(result.data.stats.acceptanceRate, null);
  assert.equal(result.data.contest.rating, null);
  assert.equal(result.data.contest.globalRanking, null);
});

test("LeetCode supports an unavailable contest and submission statistics response", async () => {
  const { provider } = leetcodeProviderHarness(async () => leetcodeResponse(200, leetcodePayload({ stats: false, contest: false })));
  const result = await provider.sync();
  assert.equal(result.data.stats.totalSolved, null);
  assert.equal(result.data.contest.rating, null);
});

test("LeetCode reports network errors and retains the previous successful cache", async () => {
  const first = leetcodeProviderHarness(successfulLeetCodeFetch());
  await first.provider.sync();
  const cacheBefore = first.storage.get(first.api.leetcodeCacheKey);
  const second = leetcodeProviderHarness(async () => { throw new Error("offline"); }, first.storage);
  const result = await second.provider.sync({ force: true });
  assert.equal(result.cached, true);
  assert.equal(result.data.stats.totalSolved, 120);
  assert.match(result.error, /offline/);
  assert.equal(first.storage.get(first.api.leetcodeCacheKey), cacheBefore);
});

test("LeetCode rate limiting returns a cached snapshot and does not retry or overwrite it", async () => {
  const first = leetcodeProviderHarness(successfulLeetCodeFetch());
  await first.provider.sync();
  const cacheBefore = first.storage.get(first.api.leetcodeCacheKey);
  let calls = 0;
  const second = leetcodeProviderHarness(async () => { calls++; return leetcodeResponse(429, { message: "Too many requests" }, { "Retry-After": "90" }); }, first.storage);
  const result = await second.provider.sync({ force: true });
  assert.equal(calls, 1);
  assert.equal(result.rateLimited, true);
  assert.match(result.error, /rate-limited.*90 seconds/i);
  assert.equal(result.data.stats.totalSolved, 120);
  assert.equal(first.storage.get(first.api.leetcodeCacheKey), cacheBefore);
});

test("LeetCode recognizes a GraphQL rate-limit error returned with HTTP 200", async () => {
  const { provider } = leetcodeProviderHarness(async () => leetcodeResponse(200, { data: { matchedUser: null }, errors: [{ message: "Too many requests; rate limit exceeded." }] }));
  const result = await provider.sync();
  assert.equal(result.rateLimited, true);
  assert.match(result.error, /rate-limited/i);
});

test("Manual LeetCode refresh bypasses its cache freshness window", async () => {
  let calls = 0;
  const harness = leetcodeProviderHarness(async (url, options) => { calls++; return successfulLeetCodeFetch()(url, options); });
  await harness.provider.sync();
  assert.equal(calls, 1);
  await harness.provider.sync();
  assert.equal(calls, 1);
  await harness.provider.sync({ force: true });
  assert.equal(calls, 2);
});

test("LeetCode integration preserves daily, event, GitHub cache and legacy data", async () => {
  const seed = new Map([
    ["semester4GitHub.public.v1", JSON.stringify({ data: { profile: { login: "kept" } }, fetchedAt: "2026-01-01T00:00:00.000Z" })],
    ["semester4Data", JSON.stringify({ dsa: 9, openSource: 3, codeforces: 1, codechef: 2, events: 4 })]
  ]);
  const { api, storage, provider } = leetcodeProviderHarness(successfulLeetCodeFetch(), seed);
  api.saveDailyRecord("2026-12-25", entry({ dsa: 8, events: 1 }));
  api.addEvent({ name: "Still here", category: "Meetup", status: "Registered", startDate: "2026-12-30" });
  const beforeJournal = storage.get("semester4Journal.v1");
  const beforeEvents = api.getStateSnapshot().events[0].name;
  const beforeGitHub = storage.get("semester4GitHub.public.v1");
  const beforeLegacy = storage.get("semester4Data");
  const beforeTotals = { ...api.getStatistics("2026-12-25").totals };
  await provider.sync();
  assert.equal(storage.get(api.leetcodeCacheKey) !== undefined, true);
  assert.equal(storage.get("semester4Journal.v1"), beforeJournal);
  assert.equal(storage.get("semester4GitHub.public.v1"), beforeGitHub);
  assert.equal(storage.get("semester4Data"), beforeLegacy);
  assert.deepEqual({ ...api.getStatistics("2026-12-25").totals }, beforeTotals);
  assert.equal(api.getStateSnapshot().events[0].name, beforeEvents);
});

const cfUserRated = { handle: "ananyaf07", rating: 1900, maxRating: 2100, rank: "expert", maxRank: "candidate master" };
const cfRatingHistory = [
  { contestId: 100, contestName: "Codeforces Round #100", rank: 400, oldRating: 1800, newRating: 1850, ratingUpdateTimeSeconds: 1790000000 },
  { contestId: 101, contestName: "Codeforces Round #101", rank: 120, oldRating: 1850, newRating: 1900, ratingUpdateTimeSeconds: 1791000000 }
];
const cfSubmissions = [
  { id: 5, verdict: "OK", creationTimeSeconds: 1792000000, contestId: 101, problem: { contestId: 101, index: "A", name: "New Problem", rating: 800, tags: ["implementation"] } },
  { id: 4, verdict: "WRONG_ANSWER", creationTimeSeconds: 1791990000, contestId: 101, problem: { contestId: 101, index: "A", name: "New Problem", rating: 800, tags: ["implementation"] } },
  { id: 3, verdict: "OK", creationTimeSeconds: 1790000000, contestId: 100, problem: { contestId: 100, index: "B", name: "Another Problem", tags: ["math", "greedy"] } },
  { id: 2, verdict: "OK", creationTimeSeconds: 1789990000, contestId: 100, problem: { contestId: 100, index: "B", name: "Another Problem" } }
];
function cfPayload(result, status = "OK", comment = undefined) {
  return { status, ...(comment ? { comment } : {}), ...(status === "OK" ? { result } : {}) };
}
function codeforcesHarness(fetchImpl, seed = new Map()) {
  const { api, storage } = createHarness(seed);
  let fakeNow = 0;
  const waits = [];
  const provider = api.createCodeforcesProvider({ username: "ananyaf07", storage: {
    getItem(key) { return storage.has(key) ? storage.get(key) : null; },
    setItem(key, value) { storage.set(key, String(value)); }
  }, requestImpl: fetchImpl, now: () => new Date().toISOString(), nowMs: () => fakeNow,
  waitImpl: async (ms) => { waits.push(ms); fakeNow += ms; } });
  return { api, storage, provider, waits };
}
function successfulCodeforcesFetch(calls = [], { user = cfUserRated, ratings = cfRatingHistory, submissions = cfSubmissions } = {}) {
  return async (url) => {
    calls.push(url);
    const endpoint = new URL(url);
    if (endpoint.pathname.endsWith("/user.info")) return cfPayload([user]);
    if (endpoint.pathname.endsWith("/user.rating")) return cfPayload(ratings);
    if (endpoint.pathname.endsWith("/user.status")) return cfPayload(submissions);
    return cfPayload(undefined, "FAILED", "Unknown method");
  };
}

test("Codeforces uses official endpoints and correct public API parameters", async () => {
  const calls = [];
  const { provider, waits } = codeforcesHarness(successfulCodeforcesFetch(calls));
  const result = await provider.sync();
  assert.equal(result.data.username, "ananyaf07");
  assert.equal(result.data.profile.rating, 1900);
  assert.equal(result.data.ratedContestCount, 2);
  assert.equal(calls.length, 3);
  assert.equal(new URL(calls[0]).pathname, "/api/user.info");
  assert.equal(new URL(calls[0]).searchParams.get("handles"), "ananyaf07");
  assert.equal(new URL(calls[1]).pathname, "/api/user.rating");
  assert.equal(new URL(calls[1]).searchParams.get("handle"), "ananyaf07");
  assert.equal(new URL(calls[2]).pathname, "/api/user.status");
  assert.equal(new URL(calls[2]).searchParams.get("from"), "1");
  assert.equal(new URL(calls[2]).searchParams.get("count"), "1000");
  assert.deepEqual(Array.from(waits), [2100, 2100]);
});

test("Codeforces rated profile displays current and maximum rank and rating", async () => {
  const { provider } = codeforcesHarness(successfulCodeforcesFetch([], { user: cfUserRated }));
  const profile = (await provider.sync()).data.profile;
  assert.equal(profile.isRated, true);
  assert.equal(profile.rating, 1900);
  assert.equal(profile.maxRating, 2100);
  assert.equal(profile.rank, "expert");
  assert.equal(profile.maxRank, "candidate master");
});

test("Codeforces unrated profile does not show rating zero", async () => {
  const user = { handle: "ananyaf07", maxRating: 0 };
  const { provider } = codeforcesHarness(successfulCodeforcesFetch([], { user, ratings: [] }));
  const result = await provider.sync();
  assert.equal(result.data.profile.isRated, false);
  assert.equal(result.data.profile.rating, null);
  assert.equal(result.data.profile.rank, null);
  assert.equal(result.data.ratedContestCount, 0);
});

test("Codeforces contest history includes contest date, rank and rating change", async () => {
  const { provider } = codeforcesHarness(successfulCodeforcesFetch());
  const history = (await provider.sync()).data.contests;
  assert.equal(history[0].name, "Codeforces Round #100");
  assert.equal(history[0].date, 1790000000);
  assert.equal(history[0].rank, 400);
  assert.equal(history[0].oldRating, 1800);
  assert.equal(history[0].newRating, 1850);
  assert.equal(history[0].change, 50);
});

test("Codeforces empty contest history is valid", async () => {
  const { provider } = codeforcesHarness(successfulCodeforcesFetch([], { ratings: [] }));
  const result = await provider.sync();
  assert.deepEqual(Array.from(result.data.contests), []);
  assert.equal(result.data.ratedContestCount, 0);
});

test("Codeforces counts unique accepted problems once in the submission sample", async () => {
  const { provider } = codeforcesHarness(successfulCodeforcesFetch());
  const data = (await provider.sync()).data;
  assert.equal(data.submissionWindow, 4);
  assert.equal(data.uniqueSolved, 2);
  assert.equal(data.recentSolved.length, 2);
  assert.equal(data.recentSolved[0].index, "A");
  assert.equal(data.recentSolved[0].rating, 800);
  assert.deepEqual(Array.from(data.recentSolved[0].tags), ["implementation"]);
});

test("Codeforces missing rating and problem metadata remains unavailable", async () => {
  const user = { handle: "ananyaf07" };
  const submissions = [{ verdict: "OK", problem: { name: "Untitled metadata" } }];
  const { provider } = codeforcesHarness(successfulCodeforcesFetch([], { user, ratings: [], submissions }));
  const data = (await provider.sync()).data;
  assert.equal(data.profile.rating, null);
  assert.equal(data.profile.maxRating, null);
  assert.equal(data.recentSolved[0].index, null);
  assert.equal(data.recentSolved[0].rating, null);
  assert.deepEqual(Array.from(data.recentSolved[0].tags), []);
});

test("Codeforces network errors preserve and display cached data", async () => {
  const first = codeforcesHarness(successfulCodeforcesFetch());
  await first.provider.sync();
  const before = first.storage.get(first.api.codeforcesCacheKey);
  const second = codeforcesHarness(async () => { throw new Error("network offline"); }, first.storage);
  const result = await second.provider.sync({ force: true });
  assert.equal(result.cached, true);
  assert.equal(result.data.uniqueSolved, 2);
  assert.match(result.error, /network offline/i);
  assert.equal(first.storage.get(first.api.codeforcesCacheKey), before);
});

test("Codeforces API failure is reported and leaves successful cache untouched", async () => {
  const first = codeforcesHarness(successfulCodeforcesFetch());
  await first.provider.sync();
  const before = first.storage.get(first.api.codeforcesCacheKey);
  const second = codeforcesHarness(async (url) => new URL(url).pathname.endsWith("/user.info")
    ? cfPayload([cfUserRated])
    : cfPayload(undefined, "FAILED", "Handle not found"), first.storage);
  const result = await second.provider.sync({ force: true });
  assert.equal(result.cached, true);
  assert.match(result.error, /Handle not found/);
  assert.equal(first.storage.get(first.api.codeforcesCacheKey), before);
});

test("Codeforces API call-limit response is surfaced as rate limited", async () => {
  const { provider } = codeforcesHarness(async () => cfPayload(undefined, "FAILED", "Call limit exceeded"));
  const result = await provider.sync();
  assert.equal(result.rateLimited, true);
  assert.match(result.error, /rate-limited/i);
});

test("Manual Codeforces refresh bypasses the successful cache", async () => {
  let calls = 0;
  const { provider } = codeforcesHarness(async (url) => { calls++; return successfulCodeforcesFetch()(url); });
  await provider.sync();
  assert.equal(calls, 3);
  await provider.sync();
  assert.equal(calls, 3);
  await provider.sync({ force: true });
  assert.equal(calls, 6);
});

test("Codeforces integration preserves manual, legacy, GitHub and LeetCode data", async () => {
  const seed = new Map([
    ["semester4GitHub.public.v1", JSON.stringify({ data: { profile: { login: "kept" } } })],
    ["semester4LeetCode.public.v1", JSON.stringify({ data: { username: "kept" } })],
    ["semester4Data", JSON.stringify({ dsa: 9, openSource: 3, codeforces: 7, codechef: 2, events: 4 })]
  ]);
  const { api, storage, provider } = codeforcesHarness(successfulCodeforcesFetch(), seed);
  api.saveDailyRecord("2026-12-25", entry({ dsa: 8, codeforces: 3, events: 1 }));
  api.addEvent({ name: "Kept field note", category: "Meetup", status: "Registered", startDate: "2026-12-30" });
  const beforeJournal = storage.get("semester4Journal.v1");
  const beforeLegacy = storage.get("semester4Data");
  const beforeGitHub = storage.get("semester4GitHub.public.v1");
  const beforeLeetCode = storage.get("semester4LeetCode.public.v1");
  const beforeTotals = { ...api.getStatistics("2026-12-25").totals };
  const beforeEvent = api.getStateSnapshot().events[0].name;
  await provider.sync();
  assert.equal(storage.has(api.codeforcesCacheKey), true);
  assert.equal(storage.get("semester4Journal.v1"), beforeJournal);
  assert.equal(storage.get("semester4Data"), beforeLegacy);
  assert.equal(storage.get("semester4GitHub.public.v1"), beforeGitHub);
  assert.equal(storage.get("semester4LeetCode.public.v1"), beforeLeetCode);
  assert.deepEqual({ ...api.getStatistics("2026-12-25").totals }, beforeTotals);
  assert.equal(api.getStateSnapshot().events[0].name, beforeEvent);
});

test("Codeforces browser transport uses the official JSONP callback and cleans it up", async () => {
  const { api, context } = createHarness();
  let appendedScript;
  const documentRef = {
    createElement(tag) { assert.equal(tag, "script"); return { remove() { this.removed = true; } }; },
    head: { append(script) {
      appendedScript = script;
      const callback = new URL(script.src).searchParams.get("jsonp");
      assert.match(callback, /^cf_jsonp_/);
      assert.equal(script.async, true);
      context[callback]({ status: "OK", result: [] });
    } }
  };
  const payload = await api.requestCodeforcesJsonp("https://codeforces.com/api/user.rating?handle=ananyaf07", documentRef);
  assert.equal(payload.status, "OK");
  assert.deepEqual(Array.from(payload.result), []);
  const callback = new URL(appendedScript.src).searchParams.get("jsonp");
  assert.equal(context[callback], undefined);
  assert.equal(appendedScript.removed, true);
});

function codechefHarness(loadPublicData = null, seed = new Map()) {
  const { api, storage } = createHarness(seed);
  const storageAdapter = { getItem(key) { return storage.has(key) ? storage.get(key) : null; }, setItem(key, value) { storage.set(key, String(value)); } };
  const provider = api.createCodeChefProvider({ username: "amaze_card_53", storage: storageAdapter, loadPublicData, now: () => "2026-12-13T00:00:00.000Z" });
  const manual = api.createCodeChefManualStore({ storage: storageAdapter, now: () => "2026-12-13T00:00:00.000Z" });
  return { api, storage, provider, manual };
}

test("CodeChef profile is identified and an unrated account does not display rating zero", () => {
  const { api } = createHarness();
  const data = api.normalizeCodeChefStats({ username: "different" });
  assert.equal(data.username, "amaze_card_53");
  assert.equal(data.profileUrl, "https://www.codechef.com/users/amaze_card_53");
  assert.equal(data.currentRating, null);
  assert.equal(data.highestRating, null);
  assert.deepEqual(Array.from(data.contests), []);
});

test("CodeChef preserves manually entered rated profile statistics and contest history", () => {
  const { manual } = codechefHarness();
  const saved = manual.save({ currentRating: 1540, highestRating: 1600, division: "3-star · Division 3", globalRank: 14000, countryRank: 12000, ratedContests: 8 });
  const withContest = manual.addContest({ name: "Starters 200", date: "2026-12-01", rank: 120, ratingBefore: 1520, ratingAfter: 1540 });
  assert.equal(saved.source, "manual");
  assert.equal(withContest.data.currentRating, 1540);
  assert.equal(withContest.data.contests[0].ratingChange, 20);
  assert.equal(manual.read().data.ratedContests, 8);
});

test("CodeChef missing manual statistics remain unavailable", () => {
  const { manual } = codechefHarness();
  const data = manual.save({ division: "", contests: [{ name: "Unknown", rank: "", ratingBefore: null }] }).data;
  assert.equal(data.currentRating, null);
  assert.equal(data.globalRank, null);
  assert.equal(data.division, null);
  assert.equal(data.contests[0].rank, null);
  assert.equal(data.contests[0].ratingChange, null);
});

test("CodeChef future public provider caches successful snapshots and preserves them on network failure", async () => {
  const first = codechefHarness(async () => ({ currentRating: 1500, highestRating: 1510, ratedContests: 2 }));
  const successful = await first.provider.sync();
  const before = first.storage.get(first.api.codechefPublicCacheKey);
  assert.equal(successful.data.currentRating, 1500);
  const second = codechefHarness(async () => { throw new Error("network offline"); }, first.storage);
  const fallback = await second.provider.sync({ force: true });
  assert.equal(fallback.cached, true);
  assert.equal(fallback.data.currentRating, 1500);
  assert.match(fallback.error, /network offline/);
  assert.equal(first.storage.get(first.api.codechefPublicCacheKey), before);
});

test("CodeChef manual refresh rereads saved data without making a network request", async () => {
  let calls = 0;
  const harness = codechefHarness(async () => { calls++; throw new Error("should not fetch"); });
  harness.manual.save({ highestRating: 1400 });
  const refreshed = harness.manual.read();
  assert.equal(refreshed.data.highestRating, 1400);
  assert.equal(calls, 0);
});

test("CodeChef integration preserves journal, event, legacy and all other provider data", async () => {
  const seed = new Map([
    ["semester4GitHub.public.v1", JSON.stringify({ data: { profile: { login: "kept" } } })],
    ["semester4LeetCode.public.v1", JSON.stringify({ data: { username: "kept" } })],
    ["semester4Codeforces.public.v1", JSON.stringify({ data: { username: "kept" } })],
    ["semester4Data", JSON.stringify({ dsa: 9, openSource: 3, codeforces: 7, codechef: 2, events: 4 })]
  ]);
  const { api, storage, manual } = codechefHarness(null, seed);
  api.saveDailyRecord("2026-12-25", entry({ dsa: 8, codeforces: 3, codechef: 2, events: 1 }));
  api.addEvent({ name: "Kept field note", category: "Meetup", status: "Registered", startDate: "2026-12-30" });
  const before = Object.fromEntries(["semester4Journal.v1", "semester4Data", "semester4GitHub.public.v1", "semester4LeetCode.public.v1", "semester4Codeforces.public.v1"].map((key) => [key, storage.get(key)]));
  const totals = { ...api.getStatistics("2026-12-25").totals };
  const eventName = api.getStateSnapshot().events[0].name;
  manual.save({ ratedContests: 3 });
  assert.equal(storage.get(api.codechefManualKey) !== undefined, true);
  for (const [key, value] of Object.entries(before)) assert.equal(storage.get(key), value);
  assert.deepEqual({ ...api.getStatistics("2026-12-25").totals }, totals);
  assert.equal(api.getStateSnapshot().events[0].name, eventName);
});

const careerSamples = {
  skills: { name: "Java", category: "Programming", status: "Learning", level: "Beginner", startDate: "2026-12-01", targetDate: "2027-03-01" },
  applications: { company: "Northstar", role: "Backend Intern", status: "Applied", applicationDate: "2027-01-02", deadline: "2027-02-01" },
  organisations: { name: "Example Org", programme: "Google Summer of Code 2027", status: "Exploring" },
  contributions: { repository: "org/project", status: "PR Opened", prUrl: "https://github.com/org/project/pull/1" },
  programmeApplications: { programme: "LFX Mentorship", status: "Preparing" },
  projects: { name: "Career Board", status: "Deployed", category: "Personal", skills: "Java, REST APIs", deploymentUrl: "https://example.com" },
  milestones: { title: "First interview", date: "2027-02-03", category: "Interview" },
  weeklyReviews: { weekOf: "2027-01-04", learned: "Testing", applicationsCompleted: "2" }
};

test("Career collections support validated CRUD, unique IDs, persistence and isolated deletion", () => {
  const first = createHarness();
  const ids = {};
  for (const collection of first.api.careerCollections) ids[collection] = first.api.addCareerRecord(collection, careerSamples[collection]);
  assert.ok(Object.values(ids).every(Boolean));
  assert.throws(() => first.api.addCareerRecord("skills", careerSamples.skills), /matching record already exists/i);
  assert.throws(() => first.api.addCareerRecord("applications", { role: "Missing company", status: "Applied" }), /company is required/i);
  assert.throws(() => first.api.addCareerRecord("milestones", { title: "Bad date", date: "2027-02-30" }), /valid date/i);
  assert.equal(first.api.updateCareerRecord("skills", ids.skills, { status: "Project Applied", level: "Intermediate" }), true);
  assert.equal(first.api.listCareerRecords("skills")[0].level, "Intermediate");
  assert.equal(first.api.updateCareerRecord("applications", ids.applications, { status: "Interview" }), true);
  assert.deepEqual(Array.from(first.api.listCareerRecords("applications")[0].statusHistory, (entry) => entry.status), ["Applied", "Interview"]);
  assert.equal(first.api.deleteCareerRecord("skills", ids.skills), true);
  assert.equal(first.api.listCareerRecords("skills").length, 0);
  assert.equal(first.api.listCareerRecords("projects").length, 1);
  const reloaded = createHarness(first.storage);
  assert.equal(reloaded.api.listCareerRecords("projects")[0].id, ids.projects);
  assert.equal(reloaded.api.listCareerRecords("weeklyReviews")[0].weekOf, "2027-01-04");
  for (const collection of first.api.careerCollections.filter((name) => !["skills"].includes(name))) {
    assert.equal(reloaded.api.updateCareerRecord(collection, ids[collection], { notes: "Edited independently" }), true, `${collection} updates by ID`);
    assert.equal(reloaded.api.deleteCareerRecord(collection, ids[collection]), true, `${collection} deletes by ID`);
  }
  assert.equal(reloaded.api.listCareerRecords("skills").length, 0);
});

test("Career filters, sorting, local-date deadlines and analytics derive from saved records", () => {
  const { api } = createHarness();
  api.addCareerRecord("skills", { ...careerSamples.skills });
  api.addCareerRecord("skills", { name: "REST APIs", category: "Backend Development", status: "Completed" });
  api.addCareerRecord("applications", { ...careerSamples.applications, company: "Later", deadline: "2027-03-01" });
  api.addCareerRecord("applications", { ...careerSamples.applications, company: "Soon", status: "Interview", deadline: "2027-01-10" });
  api.addCareerRecord("organisations", careerSamples.organisations);
  api.addCareerRecord("contributions", careerSamples.contributions);
  api.addCareerRecord("contributions", { repository: "org/other", status: "Merged" });
  api.addCareerRecord("projects", careerSamples.projects);
  api.addCareerRecord("milestones", careerSamples.milestones);
  assert.equal(api.listCareerRecords("skills", { category: "Programming" }).length, 1);
  assert.equal(api.listCareerRecords("applications", { status: "Interview", sort: "deadline-asc" })[0].company, "Soon");
  const analytics = api.getCareerAnalytics("2027-01-08");
  assert.equal(analytics.skillsByStatus.Learning, 1);
  assert.equal(analytics.skillsAppliedInProjects, 2);
  assert.equal(analytics.applicationsByStatus.Applied, 1);
  assert.equal(analytics.upcomingDeadlines[0].company, "Soon");
  assert.equal(analytics.contributionsOpened, 2);
  assert.equal(analytics.contributionsMerged, 1);
  assert.equal(analytics.organisationsExplored, 1);
  assert.equal(analytics.projectsCompleted, 1);
  assert.equal(analytics.projectsDeployed, 1);
  assert.equal(analytics.milestones, 1);
});

test("Career backup export/import round-trips all journal collections and requires confirmation", () => {
  const source = createHarness();
  source.api.saveDailyRecord("2026-12-25", entry({ dsa: 6, openSource: 2 }));
  source.api.addEvent({ name: "Career meetup", category: "Meetup", status: "Registered", startDate: "2027-01-15" });
  source.api.createCodeChefManualStore().save({ currentRating: 1540, highestRating: 1600, ratedContests: 8 });
  source.api.addCareerRecord("skills", { ...careerSamples.skills, authToken: "must-not-export" });
  for (const collection of source.api.careerCollections.slice(1)) source.api.addCareerRecord(collection, careerSamples[collection]);
  const exported = source.api.exportApplicationData();
  assert.equal(exported.includes("must-not-export"), false);
  const destination = createHarness(new Map([
    ["semester4GitHub.public.v1", "keep-github"], ["semester4LeetCode.public.v1", "keep-leetcode"],
    ["semester4Codeforces.public.v1", "keep-codeforces"], ["semester4CodeChef.public.v1", "keep-codechef-cache"],
    ["semester4CodeChef.manual.v1", JSON.stringify({ data: { currentRating: 900 }, updatedAt: "before" })]
  ]));
  assert.throws(() => destination.api.importApplicationData(exported), /confirm replacement/i);
  assert.equal(destination.api.importApplicationData(exported, { confirmed: true }), true);
  assert.deepEqual({ ...destination.api.getDailyRecord("2026-12-25").output }, { dsa: 6, openSource: 2, codeforces: 0, codechef: 0, events: 0 });
  assert.equal(destination.api.getStateSnapshot().events[0].name, "Career meetup");
  for (const collection of source.api.careerCollections) assert.equal(destination.api.listCareerRecords(collection).length, 1);
  assert.equal(destination.storage.get("semester4GitHub.public.v1"), "keep-github");
  assert.equal(destination.storage.get("semester4LeetCode.public.v1"), "keep-leetcode");
  assert.equal(destination.storage.get("semester4Codeforces.public.v1"), "keep-codeforces");
  assert.equal(destination.storage.get("semester4CodeChef.public.v1"), "keep-codechef-cache");
  assert.equal(destination.api.createCodeChefManualStore().read().data.currentRating, 1540);
  assert.equal(destination.api.getStateSnapshot().version, destination.api.dataVersion);
});

test("Invalid career backup is rejected without replacing existing records or provider caches", () => {
  const { api, storage } = createHarness(new Map([["semester4GitHub.public.v1", "safe-cache"]]));
  api.addCareerRecord("projects", careerSamples.projects);
  const before = storage.get(api.storageKey);
  const bad = { format: "semester4-command-center", schemaVersion: api.dataVersion, data: { days: { "2027-02-30": {} }, events: [], career: {} } };
  assert.throws(() => api.importApplicationData(bad, { confirmed: true }), /invalid daily record/i);
  assert.equal(storage.get(api.storageKey), before);
  assert.equal(storage.get("semester4GitHub.public.v1"), "safe-cache");
  assert.equal(api.listCareerRecords("projects").length, 1);
});

test("Version 2 journals gain empty career collections in memory without losing existing data", () => {
  const version2 = {
    version: 2,
    days: { "2026-12-25": entry({ dsa: 11, codechef: 3 }) },
    events: [{ id: "event-kept", name: "Existing event", category: "Meetup", status: "Registered", startDate: "2027-01-10" }],
    legacyTotals: { dsa: 20, openSource: 4, codeforces: 2, codechef: 7, events: 1 },
    integrations: { github: { kept: true } }
  };
  const seed = new Map([["semester4Journal.v1", JSON.stringify(version2)], ["semester4GitHub.public.v1", "provider-cache"]]);
  const { api, storage } = createHarness(seed);
  assert.equal(api.getStateSnapshot().version, api.dataVersion);
  assert.deepEqual(Array.from(api.careerCollections), ["skills", "applications", "organisations", "contributions", "programmeApplications", "projects", "milestones", "weeklyReviews"]);
  assert.equal(api.getDailyRecord("2026-12-25").output.dsa, 11);
  assert.equal(api.getStateSnapshot().events[0].id, "event-kept");
  assert.equal(api.getStateSnapshot().legacyTotals.codechef, 7);
  assert.equal(storage.get("semester4Journal.v1"), JSON.stringify(version2));
  assert.equal(storage.get("semester4GitHub.public.v1"), "provider-cache");
});

test("Skill starter catalog contains the requested initial roadmap", () => {
  const { api } = createHarness();
  const catalog = api.skillStarterCatalog;
  assert.deepEqual(Array.from(catalog.Programming), ["Java", "Python", "Object-Oriented Programming"]);
  assert.deepEqual(Array.from(catalog["DSA and Competitive Programming"]), ["Data Structures and Algorithms", "Problem-solving patterns", "Competitive Programming"]);
  assert.deepEqual(Array.from(catalog["Backend Development"]), ["Spring Boot", "REST APIs", "PostgreSQL", "SQL", "JPA/Hibernate"]);
  assert.deepEqual(Array.from(catalog["AI and Machine Learning"]), ["NumPy", "Pandas", "Scikit-learn", "PyTorch", "LLM APIs", "RAG", "AI Agents", "FastAPI"]);
  assert.deepEqual(Array.from(catalog["Developer Tools"]), ["Git and GitHub", "Linux", "Docker", "Testing", "Cloud Fundamentals"]);
});

test("V5.1 GitHub activity summaries count only evidenced public signals and authored PRs", () => {
  const { api } = createHarness();
  const events = [
    { type: "PushEvent", public: true, actor: { login: "ananyaf07-bit" }, payload: { commits: [{ sha: "abc" }, { sha: "def" }] } },
    { type: "PushEvent", public: true, actor: { login: "ananyaf07-bit" }, payload: { size: 99 } },
    { type: "PullRequestEvent", public: true, actor: { login: "other" }, repo: { name: "org/repo" }, created_at: "2026-12-01T00:00:00Z", payload: { action: "opened", pull_request: { user: { login: "ananyaf07-bit" }, number: 2, title: "Fix", html_url: "https://github.com/org/repo/pull/2", created_at: "2026-12-01T00:00:00Z" } } },
    { type: "PullRequestEvent", public: true, repo: { name: "org/repo" }, payload: { action: "closed", pull_request: { user: { login: "ananyaf07-bit" }, number: 2, title: "Fix", html_url: "https://github.com/org/repo/pull/2", merged_at: "2026-12-02T00:00:00Z" } } },
    { type: "PullRequestEvent", public: true, repo: { name: "org/repo" }, payload: { pull_request: { user: { login: "someone-else" }, number: 4, html_url: "https://github.com/org/repo/pull/4" } } },
    { type: "PullRequestEvent", public: false, repo: { name: "org/repo" }, payload: { pull_request: { user: { login: "ananyaf07-bit" }, number: 5, html_url: "https://github.com/org/repo/pull/5" } } }
  ];
  assert.equal(api.collectGitHubPullRequests(events).length, 1);
  const summary = api.summarizeGitHubActivity(events);
  assert.equal(summary.pushEvents, 2);
  assert.equal(summary.commits, 2);
  assert.equal(summary.authoredPRs, 1);
  assert.equal(summary.mergedPRs, 1);
  assert.equal(api.summarizeGitHubActivity([{ type: "PushEvent", payload: { size: 9 } }]).commits, null);
});

test("V5.1 platform evidence is user attached and changes only a skill evidence field", () => {
  const seed = new Map([["semester4GitHub.public.v1", "gh-cache"], ["semester4LeetCode.public.v1", "lc-cache"], ["semester4Codeforces.public.v1", "cf-cache"]]);
  const { api, storage } = createHarness(seed);
  api.saveDailyRecord("2026-12-25", entry({ dsa: 8, codeforces: 3 }));
  api.addEvent({ name: "Kept event", category: "Meetup", status: "Registered", startDate: "2026-12-30" });
  const id = api.addCareerRecord("skills", { name: "Java", category: "Programming", status: "Learning", level: "Beginner" });
  const signal = { provider: "Codeforces · official public API", title: "3 unique solved problems", url: "https://codeforces.com/profile/ananyaf07" };
  assert.equal(api.attachPlatformEvidence(id, signal), true);
  assert.equal(api.attachPlatformEvidence(id, signal), false);
  const skill = api.listCareerRecords("skills")[0];
  assert.equal(skill.status, "Learning");
  assert.equal(skill.level, "Beginner");
  assert.match(skill.evidence, /3 unique solved problems/);
  assert.equal(api.getDailyRecord("2026-12-25").output.dsa, 8);
  assert.equal(api.getDailyRecord("2026-12-25").output.codeforces, 3);
  assert.equal(api.getStateSnapshot().events[0].name, "Kept event");
  for (const [key, value] of seed) assert.equal(storage.get(key), value);
});

test("V5.1 provider status distinguishes successful, cached and stale failure states", () => {
  const { api } = createHarness();
  assert.equal(api.providerStatusMessage("GitHub", { cached: false }).startsWith("GitHub data synced"), true);
  assert.match(api.providerStatusMessage("GitHub", { cached: true, fetchedAt: "2026-12-14T10:00:00Z" }), /Showing cached GitHub data/);
  assert.match(api.providerStatusMessage("GitHub", { cached: true, data: {}, fetchedAt: "2026-12-14T10:00:00Z", error: "Rate limited" }), /Rate limited\. Showing cached data/);
  assert.match(api.providerStatusMessage("GitHub", { error: "Network failure" }), /No cached data is available/);
});

test("V5.2 migrates existing journal data into one Semester 4 workspace without writing on read", () => {
  const legacy = {
    version: 3,
    days: { "2026-12-25": entry({ dsa: 6, openSource: 2, codeforces: 1, events: 1, checkins: { dsa: true }, reflection: { win: "First day" } }) },
    events: [{ id: "s4-event", name: "Semester event", category: "Meetup", status: "Registered", startDate: "2026-12-30" }],
    legacyTotals: { dsa: 13, openSource: 3, codeforces: 4, codechef: 2, events: 1 },
    integrations: { github: { preserved: true } },
    career: { skills: [{ id: "skill-kept", name: "Java", category: "Programming", status: "Learning" }], milestones: [{ id: "career-milestone", title: "First PR", date: "2026-12-20" }], weeklyReviews: [{ id: "career-review", weekOf: "2026-12-21" }] }
  };
  const raw = JSON.stringify(legacy);
  const keys = ["semester4GitHub.public.v1", "semester4LeetCode.public.v1", "semester4Codeforces.public.v1", "semester4CodeChef.manual.v1"];
  const seed = new Map([["semester4Journal.v1", raw], ...keys.map((key) => [key, `${key}-cached`])]);
  const { api, storage } = createHarness(seed);
  const workspace = api.getCurrentSemesterSnapshot();
  assert.equal(api.activeSemesterId, "semester-4");
  assert.equal(workspace.name, "Semester 4");
  assert.equal(workspace.startDate, "2026-12-25");
  assert.equal(workspace.days["2026-12-25"].output.dsa, 6);
  assert.equal(workspace.events[0].id, "s4-event");
  assert.equal(workspace.legacyTotals.dsa, 13);
  assert.equal(api.getStatistics("2026-12-25").totals.dsa, 19);
  assert.equal(api.getStateSnapshot().career.skills[0].id, "skill-kept");
  assert.equal(api.getStateSnapshot().career.milestones[0].id, "career-milestone");
  assert.equal(api.getStateSnapshot().career.weeklyReviews[0].id, "career-review");
  assert.equal(storage.get("semester4Journal.v1"), raw, "reading old data does not silently write a migration");
  for (const key of keys) assert.equal(storage.get(key), seed.get(key));

  api.saveDailyRecord("2026-12-26", entry({ dsa: 1 }));
  const written = JSON.parse(storage.get("semester4Journal.v1"));
  assert.equal(written.version, 4);
  assert.equal(written.activeSemesterId, "semester-4");
  assert.equal(Object.hasOwn(written, "days"), false);
  assert.equal(Object.hasOwn(written, "events"), false);
  assert.deepEqual(Object.keys(written.semesters), ["semester-4"]);
  assert.equal(written.semesters["semester-4"].days["2026-12-25"].output.dsa, 6);
  assert.equal(written.semesters["semester-4"].days["2026-12-26"].output.dsa, 1);
  assert.equal(written.semesters["semester-4"].events.length, 1, "events move once into the workspace");
});

test("V5.2 semester goals, milestones and reviews stay separate from career records", () => {
  const { api, storage } = createHarness(new Map([["semester4GitHub.public.v1", "provider-cache"]]));
  const careerMilestone = api.addCareerRecord("milestones", { title: "Career milestone", date: "2026-12-26" });
  const careerReview = api.addCareerRecord("weeklyReviews", { weekOf: "2026-12-21", learned: "Career-wide note" });
  const semesterMilestone = api.addSemesterRecord("milestones", { title: "Semester milestone", date: "2026-12-27", category: "Coursework" });
  const semesterReview = api.addSemesterRecord("weeklyReviews", { weekOf: "2026-12-28", learned: "Semester 4 learning" });
  assert.ok(careerMilestone && careerReview && semesterMilestone && semesterReview);
  assert.equal(api.listSemesterRecords("milestones").length, 1);
  assert.equal(api.listSemesterRecords("weeklyReviews").length, 1);
  assert.equal(api.listCareerRecords("milestones").length, 1);
  assert.equal(api.listCareerRecords("weeklyReviews").length, 1);
  assert.throws(() => api.addSemesterRecord("weeklyReviews", { weekOf: "2026-12-28" }), /matching semester record/i);
  assert.equal(api.updateSemesterRecord("milestones", semesterMilestone, { title: "Updated semester milestone" }), true);
  assert.equal(api.listSemesterRecords("milestones")[0].title, "Updated semester milestone");
  assert.throws(() => api.updateSemesterGoals({ dsa: 0 }), /positive whole numbers/i);
  assert.equal(api.updateSemesterGoals({ dsa: 450 }), true);
  assert.equal(api.getStatistics().goalProgress.dsa.target, 450);
  assert.equal(api.deleteSemesterRecord("milestones", semesterMilestone), true);
  assert.equal(api.listSemesterRecords("milestones").length, 0);
  assert.equal(api.listCareerRecords("milestones")[0].id, careerMilestone);
  assert.equal(api.listCareerRecords("weeklyReviews")[0].id, careerReview);
  assert.equal(JSON.parse(storage.get("semester4Journal.v1")).semesters["semester-4"].weeklyReviews[0].id, semesterReview);
  assert.equal(storage.get("semester4GitHub.public.v1"), "provider-cache");
});

test("V5.2 retains keyed workspace data while Semester 4 remains the active workspace", () => {
  const saved = { version: 4, activeSemesterId: "semester-4", semesters: {
    "semester-4": { id: "semester-4", name: "Semester 4", startDate: "2026-12-25", goals: { dsa: 300 }, days: { "2026-12-25": entry({ dsa: 2 }) }, events: [], legacyTotals: {}, milestones: [], weeklyReviews: [] },
    "semester-5": { id: "semester-5", name: "Semester 5", startDate: "2027-06-01", days: { "2027-06-01": entry({ dsa: 99 }) }, events: [], legacyTotals: {}, milestones: [], weeklyReviews: [] }
  }, career: {} };
  const { api } = createHarness(new Map([["semester4Journal.v1", JSON.stringify(saved)]]));
  assert.equal(api.getCurrentSemesterSnapshot().id, "semester-4");
  assert.equal(api.getCurrentSemesterSnapshot().days["2026-12-25"].output.dsa, 2);
  assert.equal(api.getStateSnapshot().semesters["semester-5"].days["2027-06-01"].output.dsa, 99);
  assert.equal(api.getStatistics("2026-12-25").totals.dsa, 2);
});
