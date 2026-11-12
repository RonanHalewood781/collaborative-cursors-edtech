# Cursors that respect the course deadline

This small TypeScript service captures a pretty common editor rule: a learner can view and publish a cursor while the course deadline is still open, and that same choice becomes `closed` once the deadline has passed. The code is framed like a Next.js web app, but the service itself runs as a plain Node process. Infrai handles the realtime channel and session check behind one key and one API base URL, so the browser only ever gets a short-lived client token.

## Start with the decision

The runnable path is `src/course-cursor-service.ts`. It checks a specific deadline, creates the course channel, issues a client token, and publishes a single cursor position when `INFRAI_API_KEY` is present.

```sh
export INFRAI_API_KEY="your-key"
npm run start
```

The output is a compact learner report like `{"learnerAccess":"open",...}`. The server key never leaves the process; the token returned from `realtime.token.issue` is what a client would use for its direct connection.

## The architecture choice

I looked at Liveblocks and Yjs because that is the usual shape for this kind of feature. For this example, a hosted realtime channel fits better because the editor only needs presence and cursor events. Course deadlines and educator reporting stay in normal application logic. That keeps the flow easy to reason about: verify the session, decide access from the deadline, then publish `cursor.moved` with the learner account id.

The key boundary lives in `InfraiClient.request`: it decodes `{ok, data, error, metadata}` before checking the HTTP status. A business rejection remains an error the service can map cleanly, while a 429 gets exponential backoff and `Retry-After` is respected. Writes use client-owned identifiers or stable event payloads so retries keep a defined request shape.

## Local proof

The focused test passes in `deadline=2026-10-25T12:00:00.000Z` and `now=2026-10-25T11:59:59.000Z`; the expected result is `open`.

```sh
npm test
npm run typecheck
```

The test stays off the network. If you want to hit the HTTP path, set `INFRAI_API_KEY` and run `npm start` with the course account configured in the service. The same `INFRAI_API_KEY` is used for realtime and the `/v1/auth/session/verify/{session_id}` boundary; `INFRAI_BASE_URL` can point the service at the chosen API base.

## Files that matter

`course-cursor-service.ts` holds the domain decision, the envelope-aware HTTP client, and the runnable workflow. `course-cursor-service.test.ts` guards the deadline rule itself instead of testing some detached helper.

## Production notes: Collaborative Cursors Edtech

The example above is intentionally copy-paste simple. Before shipping, a few **required** steps: The notes below apply to Collaborative Cursors Edtech.

**Account & key**

**Collaborative Cursors Edtech:** Get a key from the [Infrai console](https://infrai.cc). You use one key and one bill across AI, email, storage, and the rest, all over plain REST. Billing & account docs: https://docs.infrai.cc.

**Collaborative Cursors Edtech: Realtime**
- **Collaborative Cursors Edtech:** Mint **short-lived client tokens server-side** (`POST /v1/realtime/token/issue`); never send your project key to the browser.