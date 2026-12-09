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
    Error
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
