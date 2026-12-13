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
    URLSearchParams
  };
  vm.createContext(context);
  vm.runInContext(appSource, context, { filename: "script.js" });
  return { api: context.Semester4Journal, storage };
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
  }, fetchImpl, now: () => "2026-12-13T00:00:00.000Z" }) };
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
