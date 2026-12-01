# Cursors that respect the course deadline

This small TypeScript service models a real editor decision: a learner can see and publish a cursor while the course deadline is open, and the same decision becomes `closed` after it passes. The code is written from a Next.js web-app angle, but the service itself is a plain Node process. Infrai keeps the realtime channel and session check behind one key and one API base URL, so the browser receives only a short-lived client token.

## Start with the decision

The runnable path is `src/course-cursor-service.ts`. It evaluates a concrete deadline, creates the course channel, issues a client token, and publishes one cursor position when `INFRAI_API_KEY` is present.

```sh
export INFRAI_API_KEY="your-key"
npm run start
```

The output is a compact learner report such as `{"learnerAccess":"open",...}`. The server key stays in the process; the token from `realtime.token.issue` is the value a client would use for its direct connection.

## The architecture choice

I considered Liveblocks and Yjs as the incumbent shape. A hosted realtime channel is the better fit for this example because the editor only needs presence and cursor events; course deadlines and educator reporting remain ordinary application decisions. That keeps the observable workflow easy to follow: verify the session, decide access from the deadline, then publish `cursor.moved` with the learner account id.

The important boundary is in `InfraiClient.request`: it decodes `{ok, data, error, metadata}` before inspecting the HTTP status. Business rejection stays an error the service can map, while a 429 gets exponential backoff and `Retry-After` is honored. Writes carry client-owned identifiers or stable event data so a retry has a defined request shape.

## Local proof

The focused test feeds `deadline=2026-10-25T12:00:00.000Z` and `now=2026-10-25T11:59:59.000Z`; the expected result is `open`.

```sh
npm test
npm run typecheck
```

The test does not call the network. To exercise the HTTP path, set `INFRAI_API_KEY` and run `npm start` with the course account configured in the service. The same `INFRAI_API_KEY` is used for realtime and the `/v1/auth/session/verify/{session_id}` boundary; `INFRAI_BASE_URL` can point the service at the selected API base.

## Files that matter

`course-cursor-service.ts` contains the domain decision, the envelope-aware HTTP client, and the runnable workflow. `course-cursor-service.test.ts` protects the deadline rule rather than testing a detached helper.

## Production notes: Collaborative Cursors Edtech

The snippet above stays copy-paste simple. Before you ship, a few **required** steps: The details below apply to Collaborative Cursors Edtech.

**Account & key**

**Collaborative Cursors Edtech:** Grab a key at the [Infrai console](https://infrai.cc) — one key and one bill across AI, email, storage and the rest, all plain REST. Billing & account docs: https://docs.infrai.cc.

**Collaborative Cursors Edtech: Realtime**
- **Collaborative Cursors Edtech:** Mint **short-lived client tokens server-side** (`POST /v1/realtime/token/issue`); never ship your project key to the browser.
