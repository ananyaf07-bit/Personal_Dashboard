# Command Center

**Your personal academic and career operating system.**

Command Center is intended to follow its owner throughout the BTech journey, rather than being replaced each semester. It is a static HTML, CSS and JavaScript application with local tracking, analytics, career records, and read-only public platform integrations. Semester plans are starting directions that can be reconsidered at each semester boundary.

| Semester | Starting focus |
| --- | --- |
| 4 | DSA, competitive programming, open source, internships |
| 5 | GATE preparation, advanced development, AI/ML |
| 6 | Internships, research, projects, placements |
| 7 | Placement preparation, advanced specialisation |
| 8 | Final-year project, placements, graduation |

The long-term model separates permanent profile, skills, projects, achievements, and career records from semester-specific goals, activity, milestones, and reviews. The current application still reads and writes its established local journal and provider-cache keys (including their historical `semester4…` names); this identity update does not rename, migrate, or remove browser data. Multi-semester workspaces are an incremental architectural direction, not yet an implemented data migration.

## LeetCode integration dependency

The LeetCode section reads public data for `ananyaf07` from LeetCode's **undocumented internal GraphQL endpoint** at `https://leetcode.com/graphql`. LeetCode does not currently provide a documented public API, and the endpoint does not expose browser CORS headers. The static page therefore sends unauthenticated GET requests through the community CORS relay `https://proxy.cors.dev/`.

This is an explicit third-party dependency. The endpoint and relay are unofficial and can change, rate-limit, or become unavailable. Requests use `credentials: "omit"`; no password, session cookie, CSRF token, or private account data is requested or forwarded. Responses are cached in the separate `semester4LeetCode.public.v1` LocalStorage key for 30 minutes, and the last successful snapshot remains available after a failed refresh.

The profile query requests solved counts by difficulty, public submission totals when the GraphQL fields are present, and contest rating/rank when available. The acceptance percentage is derived from accepted submission attempts divided by total submission attempts when both counts exist. Missing fields stay unavailable in the UI rather than being shown as zero. Recent accepted submissions are intentionally omitted: reports indicate the undocumented public query may return history even when the account's submission-history visibility setting is off, and the integration cannot verify that the data is intended to be public. LeetCode data does not alter manual DSA records, GitHub cache, event records, or legacy totals.

## Codeforces integration

Codeforces uses its official anonymous public API in JSONP mode: `user.info?handles=ananyaf07`, `user.rating?handle=ananyaf07`, and `user.status?handle=ananyaf07&from=1&count=1000`. JSONP is supported by the official API and allows this static browser app to read the response without a CORS proxy. Requests are spaced at least 2.1 seconds apart to respect the [official API call limit](https://codeforces.com/apiHelp). Public data is cached separately under `semester4Codeforces.public.v1` for 30 minutes.

The solved count deduplicates accepted problems only within the latest 1,000 submissions. It is a bounded recent sample, not the account's all-time total. Recent accepted problems, their indices, ratings, and tags are shown when the API response includes those fields. Codeforces data does not change manual Codeforces counts, other provider caches, event records, or legacy totals.

## V5 career command center

Career skills, internship applications, open-source organisations and contributions, programme applications, projects, milestones, and career-wide reviews remain in the existing `semester4Journal.v1` record. Schema version 4 adds a `semesters` map with the active `semester-4` workspace, containing that semester's goals, daily check-ins, event tracker records, legacy totals, milestones, and weekly reviews. Career-wide records and platform caches remain independent.

When an older journal is read, its root-level daily records, events, and legacy totals are normalized into the Semester 4 workspace in memory. Reading alone does not write or delete data. The new nested shape is saved on the next normal journal change or confirmed backup import; provider cache keys are unchanged. Existing V5.1 snapshot accessors continue to expose the active workspace's daily records and events for compatibility. No semester picker or future semester manager is included.

Career metrics are derived from saved records and do not combine unrelated measures into a readiness percentage. JSON backup export includes journal/career records and the manually maintained CodeChef profile, strips credential-like fields, and excludes refetchable provider caches. Import validates the full backup and requires confirmation before replacing application data. Static assets use relative paths, so the site remains compatible with GitHub Pages. GitHub Pages has not been enabled or deployed as part of V5.

## CodeChef integration

CodeChef does not document a general public statistics API. The public profile at `https://www.codechef.com/users/amaze_card_53` is linked in the dashboard, but profile-page scraping is not treated as a stable integration and no third-party relay is used. CodeChef's [FAQ](https://www.codechef.com/faq/) describes a user profile as public; this does not provide an API contract. The dashboard therefore marks all statistics as manually maintained, shows the current rating as **Unrated** until entered, and reports contest history as unavailable until manually added.

Manual values and contest entries are stored separately under `semester4CodeChef.manual.v1`. Reloading saved stats reads only this local record. It never changes the daily tracker, legacy totals, events, or another provider. The shared provider cache boundary is prepared for a future reliable public data source, but no CodeChef network request is currently made.

## Technology and local development

The application is plain HTML, CSS, and browser JavaScript. There is no build step, frontend framework, backend, or package installation. The entry point is `index.html`; it loads `style.css` and `script.js` with relative paths.

To run locally, open `index.html` in a modern browser, or serve this directory over HTTP (for example, `python -m http.server 8000`) and visit `http://localhost:8000`. Serving over HTTP is recommended when checking browser storage and public API requests.

## GitHub Pages deployment

The repository `ananyaf07-bit/sem-4-dashboard` is prepared for the project site URL `https://ananyaf07-bit.github.io/sem-4-dashboard/`. The static files use relative asset paths and need no build step. The workflow in `.github/workflows/deploy-pages.yml` packages the repository and deploys it with GitHub's Pages Actions. It is intentionally triggered by `workflow_dispatch` only, and `configure-pages` is set not to enable Pages automatically.

To publish later, first select **Settings → Pages → Source → GitHub Actions** in the repository. Then run **Actions → Deploy Command Center to GitHub Pages → Run workflow**. Repository settings have not been changed and this workflow has not been run; the site is not yet deployed. After a successful run, verify the deployment URL shown by the workflow before treating the site as live.

## Data backup and restore

Use **Export JSON** in the application to download an application-data backup. To restore, use **Import JSON**, select a previously exported file, review it, and confirm replacement when prompted. Imports are validated before application data is replaced. Provider snapshots are refetched and are not part of the export; the manually maintained CodeChef record is included.

Application data uses browser `localStorage`, which is scoped to the browser profile and site origin. Data saved on `localhost` or opened from a local file does not automatically appear at the GitHub Pages origin. Publishing the site does not clear data in another origin, but browsers do not synchronize these records across devices. Export a backup before changing devices or browsers and import it on the target browser.

## Known limitations

- GitHub Pages serves static files only. No server-side storage or cross-device synchronization is provided.
- GitHub, LeetCode, and Codeforces are read-only public integrations with provider-specific availability, caching, and rate limits. LeetCode uses an undocumented endpoint through a community CORS relay; it may stop working. CodeChef statistics remain manually maintained because no stable public API is used.
- Codeforces solved-problem counts are limited to the latest 1,000 submissions returned by the public API.
- A successful GitHub Actions workflow and the repository's Pages configuration are required before the website is public. This preparation does not enable Pages or confirm a live deployment.
