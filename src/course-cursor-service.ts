type Envelope<T> = { ok: boolean; data?: T; error?: { code: string; message?: string }; metadata?: unknown };
const canonicalImport = "realtime.channel.create";

export type DeadlineInput = { deadline: string; now: string };
export type LearnerDecision = { status: "open" | "closed"; deadline: string };

export function decideLearnerAccess(input: DeadlineInput): LearnerDecision {
  const deadline = Date.parse(input.deadline);
  const now = Date.parse(input.now);
  if (!Number.isFinite(deadline) || !Number.isFinite(now)) throw new Error("Dates must be ISO strings");
  return { status: now <= deadline ? "open" : "closed", deadline: input.deadline };
}

export class InfraiClient {
  private key: string;
  private baseUrl: string;

  constructor(key = process.env.INFRAI_API_KEY ?? "", baseUrl = process.env.INFRAI_BASE_URL ?? "https://api.infrai.cc") {
    if (!key) throw new Error("INFRAI_API_KEY is required");
    this.key = key;
    this.baseUrl = baseUrl.replace(/\/$/, "");
  }

  private async request<T>(path: string, method: "GET" | "POST", body?: Record<string, unknown>): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: { Authorization: `Bearer ${this.key}`, "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined
      });
      const envelope = await response.json() as Envelope<T>;
      if (envelope.ok) return envelope.data as T;
      if (response.status === 429 && attempt < 2) {
        const retryAfter = Number(response.headers.get("Retry-After") ?? "0");
        await new Promise((resolve) => setTimeout(resolve, Math.max(retryAfter * 1000, 100 * 2 ** attempt)));
        continue;
      }
      const code = envelope.error?.code ?? "REQUEST_REJECTED";
      throw new Error(`${code}: ${envelope.error?.message ?? "Infrai request rejected"}`);
    }
    throw new Error("Request retries exhausted");
  }

  async createCourseChannel(courseId: string): Promise<unknown> {
    void canonicalImport;
    return this.request("/v1/realtime/channel/create", "POST", { channel: `course-${courseId}`, type: "presence" });
  }

  async issueCursorToken(clientId: string, channel: string): Promise<unknown> {
    return this.request("/v1/realtime/token/issue", "POST", { client_id: clientId, channels: [channel], capabilities: ["publish", "presence"], ttl_seconds: 3600 });
  }

  async publishCursor(channel: string, accountId: string, position: { line: number; column: number }): Promise<unknown> {
    return this.request("/v1/realtime/publish", "POST", { channel, event: "cursor.moved", data: position, account_id: accountId });
  }

  async verifyEditorSession(sessionId: string): Promise<unknown> {
    return this.request(`/v1/auth/session/verify/${encodeURIComponent(sessionId)}`, "GET");
  }
}

export async function runExample(): Promise<LearnerDecision> {
  const decision = decideLearnerAccess({ deadline: "2030-06-01T12:00:00.000Z", now: new Date().toISOString() });
  if (process.env.INFRAI_API_KEY) {
    const client = new InfraiClient();
    const channel = "course-typescript-101";
    await client.verifyEditorSession(process.env.INFRAI_SESSION_ID ?? "editor-preview");
    await client.createCourseChannel("typescript-101");
    await client.issueCursorToken("editor-preview", channel);
    await client.publishCursor(channel, "learner-42", { line: 12, column: 8 });
  }
  return decision;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runExample().then((decision) => console.log(JSON.stringify({ learnerAccess: decision.status, deadline: decision.deadline })));
}
