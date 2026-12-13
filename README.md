# Semester 4 Command Center

Static HTML, CSS and JavaScript journal with local daily tracking, analytics, event records, and read-only public platform integrations.

## LeetCode integration dependency

The LeetCode section reads public data for `ananyaf07` from LeetCode's **undocumented internal GraphQL endpoint** at `https://leetcode.com/graphql`. LeetCode does not currently provide a documented public API, and the endpoint does not expose browser CORS headers. The static page therefore sends unauthenticated GET requests through the community CORS relay `https://proxy.cors.dev/`.

This is an explicit third-party dependency. The endpoint and relay are unofficial and can change, rate-limit, or become unavailable. Requests use `credentials: "omit"`; no password, session cookie, CSRF token, or private account data is requested or forwarded. Responses are cached in the separate `semester4LeetCode.public.v1` LocalStorage key for 30 minutes, and the last successful snapshot remains available after a failed refresh.

The profile query requests solved counts by difficulty, public submission totals when the GraphQL fields are present, and contest rating/rank when available. The acceptance percentage is derived from accepted submission attempts divided by total submission attempts when both counts exist. Missing fields stay unavailable in the UI rather than being shown as zero. Recent accepted submissions are intentionally omitted: reports indicate the undocumented public query may return history even when the account's submission-history visibility setting is off, and the integration cannot verify that the data is intended to be public. LeetCode data does not alter manual DSA records, GitHub cache, event records, or legacy totals.
