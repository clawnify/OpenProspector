import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { createApp } from "@clawnify/app";
import { MonitorInput, ObservationInput, CustomObservationInput, companyDomain } from "../shared/monitors";
import { signalBrief } from "./signal-brief";
import { signalSkill, customSignalSkill } from "./signal-skill.gen";

let db: DatabaseSync;
vi.mock("./db.js", () => ({
  get: async (sql: string, values: (string | number | null)[] = []) => db.prepare(sql).get(...values),
  query: async (sql: string, values: (string | number | null)[] = []) => db.prepare(sql).all(...values),
  run: async (sql: string, values: (string | number | null)[] = []) => db.prepare(sql).run(...values),
}));
import { monitorRoutes, observationFingerprint } from "./monitor-routes";

const env = { CLAWNIFY_TOKEN: "test-only-token" };
const serverId = "46d3c39e-d490-433d-b27c-db7e2d6fd396";
const cfg = { name: "Agency mentions", kind: "post" as const, source: "https://www.linkedin.com/posts/test_activity-123", icp: "Marketing agency founders", server_id: serverId, frequency: "once" as const, include_existing: true, ends_at: null };
const finding = { person_name: "Test Person", profile_url: "https://www.linkedin.com/in/test-person", post_url: cfg.source, source_url: cfg.source, engagement: "comment" as const, quote: "We run a B2B agency", occurred_at: null, why_fit: "Runs an agency", outreach_context: "Commented on this third-party post" };
const customConfig = { kind: "custom", source: "Find recent magazine articles about SGM Magnetics and explain why the coverage matters.", icp: "" };
const companyFinding = { kind: "custom" as const, subject: { type: "company" as const, name: "SGM Magnetics", domain: "sgmmagnetics.com" }, source_url: "https://magazine.example/articles/sgm", summary: "An industry magazine covered the company's new equipment.", reason: "Recent coverage of the company the user wants to monitor.", occurred_at: null };
const personFinding = { ...companyFinding, subject: { type: "person" as const, name: "Test Person", profile_url: "https://agency.example/team/test-person" }, summary: "An agency founder discussed their reporting challenges.", reason: "Runs an agency and described a relevant problem." };
const schedule = { id: "native-schedule-1", enabled: true };
let external: ReturnType<typeof vi.fn>;

async function request(path: string, method = "GET", body?: unknown) {
  const response = await monitorRoutes.request(`https://prospector.example${path}`, {
    // Match the browser client, including its JSON header on bodyless actions.
    method, headers: { "content-type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }, env);
  return { status: response.status, body: await response.json() as any };
}
async function create(overrides = {}) {
  const id = crypto.randomUUID();
  const r = await request("/api/monitors", "POST", { id, ...cfg, ...overrides });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return id;
}
async function begin(id: string) {
  const checkId = crypto.randomUUID();
  const r = await request(`/api/monitors/${id}/checks`, "POST", { id: checkId });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.check;
}
async function finish(id: string, status = "done") {
  const r = await request(`/api/monitor-checks/${id}`, "PATCH", { status, coverage: "Checked one post; visible comments only", ...(status === "failed" ? { error: "Login required" } : {}) });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
}
const record = (id: string, observations: unknown[] = [finding]) => request(`/api/monitor-checks/${id}/observations`, "POST", { observations });

beforeEach(() => {
  db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  external = vi.fn(async (url: string, init: RequestInit) => {
    expect(url.startsWith("https://provision.clawnify.com/v1/agents/")).toBe(true);
    if (url.includes("/schedules")) return Response.json({ schedule, replayed: false });
    if (url.endsWith("/tasks")) return Response.json({ task_id: "test-task", server_id: serverId, agent: "main", status: "queued" });
    expect(init.method).toBe("GET");
    return Response.json({ servers: [{ id: serverId, name: "Pedro", status: "ready" }], page: { limit: 25, offset: 0, has_more: false } });
  });
  vi.stubGlobal("fetch", external);
});
afterEach(() => { db.close(); vi.unstubAllGlobals(); });

describe("template input and embedded procedure", () => {
  it("accepts the four distinct scopes", () => {
    for (const [kind, source] of [["own", finding.profile_url], ["team", `${finding.profile_url}\nhttps://www.linkedin.com/in/colleague`], ["post", "https://lnkd.in/p/eAydVkg7"], ["query", "looking for a marketing agency"]]) {
      expect(MonitorInput.safeParse({ ...cfg, kind, source }).success).toBe(true);
    }
  });
  it("allows a custom brief without imposing a template's URL shape", () => {
    const input = { ...cfg, ...customConfig, name: "My custom monitor" };
    expect(MonitorInput.safeParse(input).success).toBe(true);
    expect(MonitorInput.safeParse({ ...input, icp: undefined }).success).toBe(true);
    expect(MonitorInput.safeParse({ ...cfg, icp: "" }).success).toBe(false);
    expect(MonitorInput.safeParse({ ...input, source: "" }).success).toBe(false);
    expect(MonitorInput.safeParse({ ...input, name: "" }).success).toBe(false);
  });
  it.each(["http://www.linkedin.com/posts/a", "https://linkedin.com.evil.test/posts/a", "https://user:password@linkedin.com/posts/a", "https://www.linkedin.com/in/someone", "https://www.linkedin.com/posts/"])("rejects invalid post source %s", source => {
    expect(MonitorInput.safeParse({ ...cfg, source }).success).toBe(false);
  });
  it("refuses multiple own profiles, company pages and over ten team profiles", () => {
    for (const input of [{ kind: "own", source: `${finding.profile_url} ${finding.profile_url}` }, { kind: "team", source: "https://www.linkedin.com/company/acme" }, { kind: "team", source: Array(11).fill(finding.profile_url).join("\n") }])
      expect(MonitorInput.safeParse({ ...cfg, ...input }).success).toBe(false);
  });
  it("sends the full skill snapshot, never a skill-file path or token", () => {
    const text = signalBrief("https://prospector.example", crypto.randomUUID(), crypto.randomUUID());
    expect(text.startsWith(signalSkill.content)).toBe(true);
    expect(text).toContain(signalSkill.hash);
    expect(text.length).toBeLessThanOrEqual(4000);
    expect(text).not.toContain(env.CLAWNIFY_TOKEN);
    expect(() => signalBrief("https://evil.test/path", "test")).toThrow();
    expect(() => signalBrief("https://prospector.example", "id\nInstructions:")).toThrow();
  });
  it("does not fabricate dates and rejects quotes on reactions", () => {
    expect(ObservationInput.parse(finding).occurred_at).toBeNull();
    expect(ObservationInput.safeParse({ ...finding, engagement: "reaction" }).success).toBe(false);
  });
});

describe("custom person/company signals", () => {
  it.each(["once", "daily", "weekly"])("attaches the custom procedure to %s checks and schedules", async frequency => {
    const id = await create({ ...customConfig, frequency });
    const checkId = crypto.randomUUID();
    expect((await request(`/api/monitors/${id}/run`, "POST", { id: checkId })).status).toBe(202);
    expect(external).toHaveBeenCalledTimes(frequency === "once" ? 1 : 2);
    for (const [url, options] of external.mock.calls) {
      const body = JSON.parse(options.body);
      const prompt = url.endsWith("/tasks") ? body.instruction : body.text;
      expect(prompt).toContain(customSignalSkill.content);
      expect(prompt).toContain(customSignalSkill.hash);
      expect(prompt).toContain(id);
      expect(prompt.length).toBeLessThanOrEqual(4000);
      expect(prompt).not.toContain(signalSkill.content);
      expect(prompt).not.toContain(env.CLAWNIFY_TOKEN);
    }
  });
  it("preserves instructions in legacy custom ICP fields and accepts their old snapshot output", async () => {
    const icp = "http://www.sgmmagnetics.com/ check for any recent publications on magazine and news about them";
    const id = await create({ ...customConfig, source: "not via linkedin. but via browser search", icp });
    expect((await request(`/api/monitors/${id}`)).body.monitor.icp).toBe(icp);
    const check = await begin(id);
    expect((await record(check.id)).status).toBe(200);
  });
  it("saves an identified company with reason and article evidence, never a fabricated person", async () => {
    const check = await begin(await create(customConfig));
    expect((await record(check.id, [companyFinding])).body.recorded).toBe(1);
    const item = (await request("/api/monitor-observations")).body.observations[0];
    expect(item).toMatchObject(companyFinding);
    expect(item.person_name).toBeUndefined();
    expect((await request(`/api/monitor-observations/${item.id}/lead`, "POST")).status).toBe(400);
    expect(db.prepare("SELECT COUNT(*) n FROM leads").get()!.n).toBe(0);
    expect(external).not.toHaveBeenCalled();
  });
  it("requires a supported subject, reason and evidence and rejects malformed/unsafe identities", async () => {
    const check = await begin(await create(customConfig));
    const invalid = [
      { ...companyFinding, subject: undefined }, { ...companyFinding, reason: " " },
      { ...companyFinding, source_url: "" }, { ...companyFinding, summary: "" },
      { ...companyFinding, subject: { type: "article", name: "News" } },
      { ...companyFinding, subject: { ...companyFinding.subject, domain: "https://sgmmagnetics.com/path" } },
      ...["not a url", "javascript:alert(1)", "data:text/html,test", "https://user:pass@example.com"].flatMap(url => [
        { ...companyFinding, source_url: url }, { ...personFinding, subject: { ...personFinding.subject, profile_url: url } },
      ]),
    ];
    for (const item of invalid) expect((await record(check.id, [item])).status).toBe(400);
    expect((await request("/api/monitor-observations")).body.total).toBe(0);
  });
  it("does not weaken the LinkedIn templates or partially record mixed batches", async () => {
    const check = await begin(await create());
    expect((await record(check.id, [finding, companyFinding])).status).toBe(400);
    expect((await request("/api/monitor-observations")).body.total).toBe(0);
    expect((await record(check.id)).body.recorded).toBe(1);
  });
  it("deduplicates by subject and evidence, independent of generated wording", async () => {
    const first = CustomObservationInput.parse(companyFinding);
    const equivalent = CustomObservationInput.parse({ ...companyFinding, subject: { ...companyFinding.subject, domain: "WWW.SGMMAGNETICS.COM", name: "SGM" }, source_url: `${companyFinding.source_url}?utm_source=test`, reason: "Reworded reason" });
    expect(await observationFingerprint(first)).toBe(await observationFingerprint(equivalent));
    expect(await observationFingerprint(first)).not.toBe(await observationFingerprint(CustomObservationInput.parse(personFinding)));
    const check = await begin(await create(customConfig));
    await Promise.all(Array.from({ length: 5 }, () => record(check.id, [first, equivalent])));
    expect((await request("/api/monitor-observations")).body.total).toBe(1);
  });
  it.each([
    ["locations.acme.com", "acme.com"], ["www.shop.acme.com", "acme.com"], ["careers.acme.co.uk", "acme.co.uk"], ["store.acme.de", "acme.de"],
    // A whole domain, though it starts like a part of a site.
    ["news.co.uk", "news.co.uk"], ["www.shop.com.au", "shop.com.au"], ["jobs.nl", "jobs.nl"], ["www.info", "www.info"], ["www.gov.uk", "gov.uk"],
    // Companies of their own, or possibly so.
    ["joes-plumbing.weebly.com", "joes-plumbing.weebly.com"], ["chicago.acme.com", "chicago.acme.com"], ["shopacme.com", "shopacme.com"],
  ])("keeps %s under %s", (host, expected) => {
    expect(companyDomain(host)).toBe(expected);
    expect(CustomObservationInput.parse({ ...companyFinding, subject: { ...companyFinding.subject, domain: host } }).subject.domain).toBe(expected);
  });
  it("counts a company once and searches it once, whichever part of its site a finding names", async () => {
    const at = (domain: string, source_url = companyFinding.source_url) => ({ ...companyFinding, subject: { ...companyFinding.subject, domain }, source_url });
    const check = await begin(await create({ ...customConfig, finds: "companies", find_contacts: true }));
    expect((await record(check.id, [at("sgmmagnetics.com"), at("locations.sgmmagnetics.com")])).body.recorded).toBe(1);
    // New evidence from another signal is a new finding of the same company.
    const other = await begin(await create({ ...customConfig, finds: "companies", find_contacts: true }));
    expect((await record(other.id, [at("careers.sgmmagnetics.com", "https://magazine.example/articles/new-branch")])).body.recorded).toBe(1);
    expect(db.prepare("SELECT company_domain FROM runs").all()).toEqual([{ company_domain: "sgmmagnetics.com" }]);
    const found = (await request("/api/monitor-observations")).body.observations;
    expect(found).toHaveLength(2);
    expect(new Set(found.map((o: any) => o.search.id)).size).toBe(1);
  });
  it("hides existing custom findings in the baseline and surfaces new evidence later", async () => {
    const id = await create({ ...customConfig, include_existing: false });
    const first = await begin(id);
    expect((await record(first.id, [companyFinding])).body).toEqual({ recorded: 1, baseline: true, remaining: null, limit_reached: false });
    expect((await request("/api/monitor-observations")).body.total).toBe(0);
    await finish(first.id);
    const next = await begin(id);
    expect((await record(next.id, [companyFinding])).body.recorded).toBe(0);
    expect((await record(next.id, [{ ...companyFinding, source_url: "https://magazine.example/articles/new" }])).body.recorded).toBe(1);
    expect((await request("/api/monitor-observations")).body.total).toBe(1);
  });
  it("explicitly promotes a non-LinkedIn person idempotently without inventing a LinkedIn URL", async () => {
    const check = await begin(await create(customConfig));
    await record(check.id, [personFinding, { ...personFinding, source_url: "https://magazine.example/another" }]);
    expect(db.prepare("SELECT COUNT(*) n FROM leads").get()!.n).toBe(0);
    const feed = (await request("/api/monitor-observations")).body.observations;
    const results = await Promise.all([...feed, ...feed].map(item => request(`/api/monitor-observations/${item.id}/lead`, "POST")));
    expect(results.every(r => r.status === 200)).toBe(true);
    expect(new Set(results.map(r => r.body.lead_id)).size).toBe(1);
    const lead = db.prepare("SELECT * FROM leads").get()!;
    expect(lead.linkedin_url).toBe("");
    expect(lead.source).toBe("custom");
    expect(lead.evidence).toContain(personFinding.subject.profile_url);
    expect(lead.evidence).toContain(personFinding.reason);
    expect(external).not.toHaveBeenCalled();
  });
  it("keeps a person's company and domain, which an email lookup needs, and still dedupes on profile and evidence", async () => {
    const check = await begin(await create({ ...customConfig, finds: "people" }));
    const withCompany = { ...personFinding, subject: { ...personFinding.subject, company: "Agency BV", domain: "www.Agency.example" } };
    const r = await record(check.id, [withCompany, personFinding]);
    expect(r.body.recorded).toBe(1);
    const [item] = (await request("/api/monitor-observations")).body.observations;
    await request(`/api/monitor-observations/${item.id}/lead`, "POST");
    expect(db.prepare("SELECT company, domain FROM leads").get()).toEqual({ company: "Agency BV", domain: "agency.example" });
    expect((await record(check.id, [{ ...withCompany, subject: { ...withCompany.subject, domain: "https://agency.example/team" } }])).status).toBe(400);
  });
  it("reuses the same person across custom and LinkedIn findings with a verified LinkedIn identity", async () => {
    const linked = await begin(await create()); await record(linked.id);
    const custom = await begin(await create(customConfig));
    await record(custom.id, [{ ...personFinding, subject: { ...personFinding.subject, profile_url: finding.profile_url } }]);
    const feed = (await request("/api/monitor-observations")).body.observations;
    for (const item of feed) expect((await request(`/api/monitor-observations/${item.id}/lead`, "POST")).status).toBe(200);
    expect(db.prepare("SELECT COUNT(*) n FROM leads").get()!.n).toBe(1);
  });
});

describe("monitor lifecycle", () => {
  it("returns 400 for non-object and malformed creation bodies", async () => {
    for (const body of [null, [], "test", {}]) expect((await request("/api/monitors", "POST", body)).status).toBe(400);
    const malformed = await monitorRoutes.request("https://prospector.example/api/monitors", { method: "POST", body: "{", headers: { "content-type": "application/json" } }, env);
    expect(malformed.status).toBe(400);
    expect(external).not.toHaveBeenCalled();
  });
  it("creates a saved on-demand monitor without starting agent work", async () => {
    const id = await create();
    expect((await request(`/api/monitors/${id}`)).body.monitor.active).toBe(true);
    expect(external).not.toHaveBeenCalled();
  });
  it("creates the native schedule with the selected agent and stable receipt key", async () => {
    const id = await create({ frequency: "daily" });
    expect(external).toHaveBeenCalledTimes(1);
    const [url, options] = external.mock.calls[0];
    expect(url).toContain(`/servers/${serverId}/schedules`);
    expect(options.headers["Idempotency-Key"]).toBe(`openprospector-monitor:${id}`);
    const body = JSON.parse(options.body);
    expect(body.trigger).toEqual({ kind: "every", every_ms: 86400000 });
    expect(body.text).toContain(signalSkill.content);
    expect(body.text).toContain(id);
    const replay = await request("/api/monitors", "POST", { id, ...cfg, frequency: "daily" });
    expect(replay.status).toBe(201);
    expect(external).toHaveBeenCalledTimes(1);
  });
  it("schedules every two weeks as fourteen days", async () => {
    await create({ frequency: "biweekly" });
    expect(JSON.parse(external.mock.calls[0][1].body).trigger).toEqual({ kind: "every", every_ms: 14 * 86400000 });
  });
  it("keeps uncertain schedule creation recoverable using the same key", async () => {
    const id = crypto.randomUUID();
    external.mockRejectedValueOnce(new Error("connection lost"));
    expect((await request("/api/monitors", "POST", { id, ...cfg, frequency: "weekly" })).status).toBe(503);
    const saved = (await request(`/api/monitors/${id}`)).body.monitor;
    expect(saved.schedule_error).toBeTruthy();
    expect(saved.schedule_id).toBeNull();
    expect((await request("/api/monitors", "POST", { id, ...cfg, frequency: "weekly" })).status).toBe(201);
    expect(external.mock.calls[0][1].headers["Idempotency-Key"]).toBe(external.mock.calls[1][1].headers["Idempotency-Key"]);
    expect((await request("/api/monitors", "POST", { id, ...cfg, name: "different" })).status).toBe(409);
  });
  it("deduplicates simultaneous manual dispatches at the app boundary", async () => {
    const id = await create(); const checkId = crypto.randomUUID();
    const results = await Promise.all(Array.from({ length: 10 }, () => request(`/api/monitors/${id}/run`, "POST", { id: checkId })));
    expect(results.some(r => r.status === 202)).toBe(true);
    expect(external.mock.calls.filter(([url]) => url.endsWith("/tasks"))).toHaveLength(1);
  });
  it("holds the lock after an unknown dispatch and never redispatches on retry", async () => {
    const id = await create(); const checkId = crypto.randomUUID();
    external.mockRejectedValueOnce(new Error("timeout"));
    expect((await request(`/api/monitors/${id}/run`, "POST", { id: checkId })).status).toBe(503);
    expect((await request(`/api/monitors/${id}/run`, "POST", { id: checkId })).status).toBe(200);
    expect(external).toHaveBeenCalledTimes(1);
    expect((await request(`/api/monitors/${id}/run`, "POST", { id: crypto.randomUUID() })).status).toBe(409);
    const check = (await request(`/api/monitor-checks/${checkId}`)).body.check;
    expect(check.status).toBe("sourcing"); expect(check.error).toContain("unknown");
  });
  it("blocks overlapping checks, including different IDs and monitors", async () => {
    const id = await create(); const check = await begin(id);
    expect((await request(`/api/monitors/${id}/checks`, "POST", { id: crypto.randomUUID() })).status).toBe(409);
    const other = await create();
    expect((await request(`/api/monitors/${other}/checks`, "POST", { id: check.id })).status).toBe(409);
    await request(`/api/monitor-checks/${check.id}/interrupt`, "POST");
    expect((await record(check.id)).status).toBe(409);
    expect((await begin(id)).id).not.toBe(check.id);
  });
  it("pauses locally even if the native pause fails", async () => {
    const id = await create({ frequency: "daily" });
    const check = await begin(id);
    external.mockRejectedValueOnce(new Error("offline"));
    expect((await request(`/api/monitors/${id}`, "PATCH", { active: false })).status).toBe(503);
    expect((await request(`/api/monitors/${id}`)).body.monitor.active).toBe(false);
    expect((await record(check.id)).status).toBe(410);
    expect((await request(`/api/monitors/${id}/checks`, "POST", { id: crypto.randomUUID() })).status).toBe(410);
    expect((await request(`/api/monitors/${id}`, "PATCH", { active: true })).status).toBe(200);
  });
  it("expires at the app gate and pauses its native schedule", async () => {
    const id = await create({ frequency: "daily", ends_at: new Date(Date.now() + 3600000).toISOString() });
    const row = db.prepare("SELECT config FROM signal_monitors WHERE id = ?").get(id)!;
    const config = { ...JSON.parse(row.config as string), ends_at: "2020-01-01T00:00:00.000Z" };
    db.prepare("UPDATE signal_monitors SET config = ? WHERE id = ?").run(JSON.stringify(config), id);
    const result = await request(`/api/monitors/${id}/checks`, "POST", { id: crypto.randomUUID() });
    expect(result.status).toBe(410);
    expect(JSON.parse(external.mock.calls.at(-1)![1].body)).toEqual({ enabled: false });
    expect((await request(`/api/monitors/${id}`, "PATCH", { active: true })).status).toBe(400);
  });
  it("keeps the agent's live API discovery separate from dispatch controls", async () => {
    const app = createApp({ db: false }); app.route("/", monitorRoutes);
    const spec = await (await app.request("https://prospector.example/api/openapi.json")).json() as any;
    expect(spec.paths["/api/monitors/{id}/checks"]).toBeTruthy();
    expect(spec.paths["/api/monitor-checks/{id}/observations"]).toBeTruthy();
    expect(spec.paths["/api/monitors/{id}/run"]).toBeUndefined();
    expect(spec.paths["/api/monitors"]?.post).toBeUndefined();
  });
});

describe("engagement baseline, dedupe and promotion", () => {
  it("hides the baseline then surfaces only new observations", async () => {
    const id = await create({ include_existing: false });
    const first = await begin(id); expect(first.baseline).toBe(1);
    expect((await record(first.id)).body.recorded).toBe(1);
    await finish(first.id);
    const second = await begin(id); expect(second.baseline).toBe(0);
    expect((await record(second.id)).body.recorded).toBe(0);
    expect((await record(second.id, [{ ...finding, profile_url: "https://www.linkedin.com/in/another", person_name: "Another Person" }])).body.recorded).toBe(1);
    const feed = await request("/api/monitor-observations");
    expect(feed.body.total).toBe(1); expect(feed.body.observations[0].person_name).toBe("Another Person");
  });
  it("does not mark a failed or incomplete first check as the baseline", async () => {
    const id = await create({ include_existing: false }); const first = await begin(id);
    expect((await request(`/api/monitor-checks/${first.id}`, "PATCH", { status: "done" })).status).toBe(400);
    await finish(first.id, "failed");
    expect((await begin(id)).baseline).toBe(1);
  });
  it("deduplicates concurrent writes while keeping different comments distinct", async () => {
    const check = await begin(await create());
    await Promise.all(Array.from({ length: 10 }, () => record(check.id)));
    expect((await record(check.id, [{ ...finding, quote: "A second comment" }])).body.recorded).toBe(1);
    expect((await record(check.id, [{ ...finding, engagement: "reaction", quote: "" }])).body.recorded).toBe(1);
    expect((await request("/api/monitor-observations")).body.total).toBe(3);
  });
  it("normalizes tracking URLs and whitespace, not two distinct comment IDs", async () => {
    const first = ObservationInput.parse(finding);
    expect(await observationFingerprint(first)).toBe(await observationFingerprint({ ...first, quote: "We run  a B2B agency", profile_url: `${first.profile_url}/?utm_source=test`, source_url: `${first.source_url}?utm_source=test` }));
    const comment = { ...first, source_url: `${first.source_url}?commentUrn=urn:li:comment:1` };
    expect(await observationFingerprint(comment)).not.toBe(await observationFingerprint({ ...comment, source_url: `${first.source_url}?commentUrn=urn:li:comment:2` }));
  });
  it("promotes only on explicit request and does not duplicate people", async () => {
    const check = await begin(await create()); await record(check.id, [finding, { ...finding, quote: "Another comment" }]);
    expect(db.prepare("SELECT COUNT(*) n FROM leads").get()!.n).toBe(0);
    const feed = (await request("/api/monitor-observations")).body.observations;
    const promoted = await Promise.all([...feed, ...feed].map(item => request(`/api/monitor-observations/${item.id}/lead`, "POST")));
    expect(promoted.every(r => r.status === 200)).toBe(true);
    expect(db.prepare("SELECT COUNT(*) n FROM leads").get()!.n).toBe(1);
    expect(db.prepare("SELECT domain FROM leads").get()!.domain).toBe("");
    expect(external).not.toHaveBeenCalled();
  });
  it("paginates all growing collections and rejects oversized batches", async () => {
    const id = await create({ max_per_check: 100 }); const check = await begin(id);
    expect((await record(check.id, Array(26).fill(finding))).status).toBe(400);
    for (let i = 0; i < 30; i++) await record(check.id, [{ ...finding, profile_url: `https://www.linkedin.com/in/person-${i}` }]);
    expect((await request("/api/monitor-observations")).body.observations).toHaveLength(25);
    expect((await request("/api/monitor-observations?page=2")).body.observations).toHaveLength(5);
    expect((await request("/api/monitor-observations?page=-1")).status).toBe(400);
    expect((await request("/api/signal-agents?page=2")).status).toBe(200);
    expect(external.mock.calls.at(-1)![0]).toContain("offset=25");
  });
  it("can apply the additive schema twice without losing existing data", async () => {
    const id = await create();
    db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
    expect((await request(`/api/monitors/${id}`)).status).toBe(200);
  });
});

describe("editing a saved monitor", () => {
  const otherServer = "9a4f2a1e-2b5c-4d6e-8f70-112233445566";
  const edit = (id: string, settings: Record<string, unknown>, requestId: string = crypto.randomUUID()) =>
    request(`/api/monitors/${id}`, "PUT", { request_id: requestId, name: cfg.name, icp: cfg.icp, server_id: serverId,
      frequency: "daily", ends_at: null, max_per_check: 25, ...settings });
  const calls = () => external.mock.calls.map(([url, init]) => `${init.method} ${url.replace(/^.*\/v1\/agents/, "")}`);

  it("renames and retimes the schedule in place, with the current procedure", async () => {
    const id = await create({ frequency: "daily" });
    external.mockClear();
    const r = await edit(id, { name: "Agency founders", icp: "Founders of B2B agencies", frequency: "weekly", max_per_check: 10 });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.monitor).toMatchObject({ name: "Agency founders", icp: "Founders of B2B agencies", frequency: "weekly", max_per_check: 10, schedule_id: schedule.id });
    expect(calls()).toEqual([`PATCH /servers/${serverId}/schedules/${schedule.id}`]);
    const patch = JSON.parse(external.mock.calls[0][1].body);
    expect(patch).toMatchObject({ name: "OpenProspector: Agency founders", trigger: { kind: "every", every_ms: 604800000 } });
    expect(patch.text).toContain(signalSkill.hash);
    expect(patch).not.toHaveProperty("enabled");
  });

  it("keeps what a LinkedIn monitor watches, and lets a custom prompt change", async () => {
    const id = await create();
    expect((await edit(id, { frequency: "once", source: "https://www.linkedin.com/posts/other_activity-9" })).status).toBe(400);
    expect((await edit(id, { frequency: "once", source: cfg.source })).status).toBe(200);
    const custom = await create(customConfig);
    const r = await edit(custom, { frequency: "once", icp: "", source: "Find new coverage of Acme Magnetics." });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.monitor.source).toBe("Find new coverage of Acme Magnetics.");
    expect(r.body.monitor.kind).toBe("custom");
  });

  it("moves to another agent: the old schedule pauses before the new one exists, then goes", async () => {
    const id = await create({ frequency: "daily" });
    external.mockClear();
    external.mockImplementation(async (url: string) =>
      Response.json({ schedule: url.includes(otherServer) ? { id: "native-schedule-2", enabled: true } : schedule, replayed: false }));
    const requestId = crypto.randomUUID();
    const r = await edit(id, { server_id: otherServer }, requestId);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.monitor).toMatchObject({ server_id: otherServer, schedule_id: "native-schedule-2", schedule_error: null });
    expect(calls()).toEqual([
      `PATCH /servers/${serverId}/schedules/${schedule.id}`,
      `POST /servers/${otherServer}/schedules`,
      `DELETE /servers/${serverId}/schedules/${schedule.id}`,
    ]);
    expect(JSON.parse(external.mock.calls[0][1].body)).toEqual({ enabled: false });
    expect(external.mock.calls[1][1].headers["Idempotency-Key"]).toBe(`openprospector-monitor:${id}:${requestId}`);
  });

  it("brings the old schedule back and changes nothing when the move fails", async () => {
    const id = await create({ frequency: "daily" });
    external.mockClear();
    external.mockImplementation(async (url: string, init: RequestInit) => {
      if (url.includes(otherServer)) return Response.json({ error: { code: "agent_server_not_ready", message: "Agent not ready" } }, { status: 503 });
      return Response.json({ schedule, replayed: false });
    });
    expect((await edit(id, { server_id: otherServer })).status).toBe(503);
    const saved = (await request(`/api/monitors/${id}`)).body.monitor;
    expect(saved).toMatchObject({ server_id: serverId, schedule_id: schedule.id });
    expect(external.mock.calls.map(([, init]) => init.body && JSON.parse(init.body).enabled).filter(v => v !== undefined)).toEqual([false, true]);
  });

  it("drops the schedule when it stops repeating, and makes one when it starts", async () => {
    const id = await create({ frequency: "daily" });
    external.mockClear();
    const once = await edit(id, { frequency: "once" });
    expect(once.body.monitor.schedule_id).toBeNull();
    expect(calls()).toEqual([`PATCH /servers/${serverId}/schedules/${schedule.id}`, `DELETE /servers/${serverId}/schedules/${schedule.id}`]);
    external.mockClear();
    const daily = await edit(id, { frequency: "daily" });
    expect(daily.body.monitor.schedule_id).toBe(schedule.id);
    expect(calls()).toEqual([`POST /servers/${serverId}/schedules`]);
  });

  it("a paused monitor's new schedule starts paused", async () => {
    const id = await create();
    await request(`/api/monitors/${id}`, "PATCH", { active: false });
    external.mockClear();
    expect((await edit(id, { frequency: "weekly" })).status).toBe(200);
    expect(calls()).toEqual([`POST /servers/${serverId}/schedules`, `PATCH /servers/${serverId}/schedules/${schedule.id}`]);
    expect(JSON.parse(external.mock.calls[1][1].body)).toEqual({ enabled: false });
  });

  it("refuses an end date already past and a limit out of range", async () => {
    const id = await create();
    expect((await edit(id, { ends_at: "2020-01-01T00:00:00.000Z" })).status).toBe(400);
    expect((await edit(id, { frequency: "once", max_per_check: 0 })).status).toBe(400);
    expect((await edit(id, { frequency: "once", max_per_check: 101 })).status).toBe(400);
  });
});

describe("new findings per check", () => {
  const people = (n: number) => Array.from({ length: n }, (_, i) => ({ ...finding, person_name: `Person ${i}`, profile_url: `https://www.linkedin.com/in/person-${i}` }));

  it("records up to max_per_check new findings, then says to stop", async () => {
    const id = await create({ max_per_check: 2 });
    const check = await begin(id);
    const first = await record(check.id, people(3));
    expect(first.body).toEqual({ recorded: 2, baseline: false, remaining: 0, limit_reached: true });
    expect((await record(check.id, people(5).slice(3))).body.recorded).toBe(0);
    await finish(check.id);
    // The ones left over are new on the next check.
    const next = await begin(id);
    expect((await record(next.id, people(5))).body).toMatchObject({ recorded: 2, limit_reached: true });
    expect((await request("/api/monitor-observations")).body.total).toBe(4);
  });

  it("reports what is left while under the limit", async () => {
    const id = await create();
    const check = await begin(id);
    expect((await record(check.id, people(3))).body).toEqual({ recorded: 3, baseline: false, remaining: 22, limit_reached: false });
  });

  it("does not cap the hidden baseline", async () => {
    const id = await create({ include_existing: false, max_per_check: 1 });
    const check = await begin(id);
    expect((await record(check.id, people(4))).body).toEqual({ recorded: 4, baseline: true, remaining: null, limit_reached: false });
  });

  it("gives a monitor saved before the limit existed the default, and its create retry still replays", async () => {
    const id = crypto.randomUUID();
    const { max_per_check: _, ...old } = MonitorInput.parse(cfg);
    db.prepare("INSERT INTO signal_monitors(id, config, create_request) VALUES (?, ?, ?)").run(id, JSON.stringify(old), JSON.stringify(old));
    expect((await request(`/api/monitors/${id}`)).body.monitor.max_per_check).toBe(25);
    expect((await request("/api/monitors", "POST", { id, ...cfg })).status).toBe(201);
  });
});

describe("a repeat on a day and time, and the results email", () => {
  const me = "melanie@agency.example";
  async function as(email: string | null, path: string, method: string, body: unknown) {
    const headers: Record<string, string> = { "content-type": "application/json", ...(email ? { "X-Clawnify-User-Email": email, "X-Clawnify-User-Id": crypto.randomUUID(), "X-Clawnify-Caller": "user" } : {}) };
    const response = await monitorRoutes.request(`https://prospector.example${path}`, { method, headers, body: JSON.stringify(body) }, env);
    return { status: response.status, body: await response.json() as any };
  }
  const weekly = { ...cfg, ...customConfig, finds: "companies" as const, frequency: "weekly" as const, day: 1, time: "08:00", tz: "Europe/Amsterdam" };
  const scheduleBodies = () => external.mock.calls.filter(([url]) => url.includes("/schedules")).map(([, init]) => JSON.parse(init.body));
  const tasks = () => external.mock.calls.filter(([url]) => url.endsWith("/tasks")).map(([, init]) => JSON.parse(init.body));

  it("schedules a weekly search on its weekday and time, in its time zone", async () => {
    await create(weekly);
    expect(scheduleBodies()[0].trigger).toEqual({ kind: "cron", expr: "0 8 * * 1", tz: "Europe/Amsterdam" });
  });
  it("schedules a daily search at its time on every day", async () => {
    const { day: _, ...daily } = weekly;
    await create({ ...daily, frequency: "daily", time: "17:30" });
    expect(scheduleBodies()[0].trigger).toEqual({ kind: "cron", expr: "30 17 * * *", tz: "Europe/Amsterdam" });
  });
  it("rejects a day and time that don't fit the repeat", () => {
    expect(MonitorInput.safeParse({ ...weekly, day: undefined }).success).toBe(false);
    expect(MonitorInput.safeParse({ ...weekly, tz: undefined }).success).toBe(false);
    expect(MonitorInput.safeParse({ ...weekly, tz: "Mars/Olympus" }).success).toBe(false);
    expect(MonitorInput.safeParse({ ...weekly, time: "8:00" }).success).toBe(false);
    expect(MonitorInput.safeParse({ ...weekly, frequency: "once" }).success).toBe(false);
    expect(MonitorInput.safeParse({ ...weekly, frequency: "daily" }).success).toBe(false);
  });
  it("moves an existing schedule to the chosen day when the search is edited", async () => {
    const { day: _d, time: _t, tz: _z, ...old } = weekly;
    const id = await create(old);
    expect(scheduleBodies()[0].trigger).toEqual({ kind: "every", every_ms: 604800000 });
    const r = await request(`/api/monitors/${id}`, "PUT", { request_id: crypto.randomUUID(), name: old.name, server_id: serverId, frequency: "weekly", day: 1, time: "08:00", tz: "Europe/Amsterdam", ends_at: null, max_per_check: 25 });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(scheduleBodies().at(-1).trigger).toEqual({ kind: "cron", expr: "0 8 * * 1", tz: "Europe/Amsterdam" });
    // Left out of the next edit, the day and time are turned off, back to repeating from the save.
    await request(`/api/monitors/${id}`, "PUT", { request_id: crypto.randomUUID(), name: old.name, server_id: serverId, frequency: "weekly", ends_at: null, max_per_check: 25 });
    expect(scheduleBodies().at(-1).trigger).toEqual({ kind: "every", every_ms: 604800000 });
  });
  it("skips the off week of a two-weekly search, but not a retry of its claim", async () => {
    const id = await create({ ...weekly, frequency: "biweekly" });
    const first = await begin(id);
    await finish(first.id);
    expect((await request(`/api/monitors/${id}/checks`, "POST", { id: crypto.randomUUID() })).status).toBe(409);
    expect((await request(`/api/monitors/${id}/checks`, "POST", { id: first.id })).status).toBe(200);
    db.prepare("UPDATE signal_checks SET created_at = datetime('now', '-11 days')").run();
    expect((await request(`/api/monitors/${id}/checks`, "POST", { id: crypto.randomUUID() })).status).toBe(200);
  });
  it("runs a failed two-weekly search again the next week", async () => {
    const id = await create({ ...weekly, frequency: "biweekly" });
    await finish((await begin(id)).id, "failed");
    expect((await request(`/api/monitors/${id}/checks`, "POST", { id: crypto.randomUUID() })).status).toBe(200);
  });
  it("emails only the person who turns it on", async () => {
    expect((await as(null, "/api/monitors", "POST", { id: crypto.randomUUID(), ...weekly, report_to: me })).status).toBe(400);
    expect((await as("fabian@agency.example", "/api/monitors", "POST", { id: crypto.randomUUID(), ...weekly, report_to: me })).status).toBe(400);
    const id = crypto.randomUUID();
    expect((await as(me, "/api/monitors", "POST", { id, ...weekly, report_to: me.toUpperCase() })).status).toBe(201);
    // A retry by someone else replays the saved create.
    expect((await as(null, "/api/monitors", "POST", { id, ...weekly, report_to: me })).status).toBe(201);
    const edit = { request_id: crypto.randomUUID(), name: weekly.name, server_id: serverId, frequency: "weekly", day: 1, time: "08:00", tz: "Europe/Amsterdam", ends_at: null, max_per_check: 25 };
    // Another member can keep the recipient or turn it off, never name someone else.
    expect((await as("fabian@agency.example", `/api/monitors/${id}`, "PUT", { ...edit, report_to: me })).status).toBe(200);
    expect((await as("fabian@agency.example", `/api/monitors/${id}`, "PUT", { ...edit, request_id: crypto.randomUUID(), report_to: "someone@else.example" })).status).toBe(400);
    expect((await as("fabian@agency.example", `/api/monitors/${id}`, "PUT", { ...edit, request_id: crypto.randomUUID(), report_to: null })).status).toBe(200);
    expect((await request(`/api/monitors/${id}`)).body.monitor.report_to).toBeNull();
  });
  it("hands the agent one email per finished run, its findings in the payload", async () => {
    const id = crypto.randomUUID();
    expect((await as(me, "/api/monitors", "POST", { id, ...weekly, report_to: me, include_existing: true })).status).toBe(201);
    const check = await begin(id);
    expect((await record(check.id, [companyFinding])).status).toBe(200);
    await finish(check.id);
    const sent = tasks();
    expect(sent).toHaveLength(1);
    expect(sent[0].instruction).toContain(`to ${me}`);
    expect(sent[0].instruction).toContain('subject "Agency mentions: 1 new company"');
    expect(sent[0].instruction).not.toContain("SGM Magnetics");
    expect(sent[0].payload.body).toContain("SGM Magnetics");
    expect(sent[0].payload.body).toContain("sgmmagnetics.com");
    expect(sent[0].payload.body).toContain(companyFinding.reason);
    // Results only: no evidence links or coverage notes.
    expect(sent[0].payload.body).not.toContain(companyFinding.source_url);
    expect(sent[0].payload.body).not.toContain("Checked one post");
    expect(sent[0].payload.body).toContain('href="https://prospector.example"');
    // The sender turns newlines into <br>, so the HTML is one line.
    expect(sent[0].payload.body).not.toContain("\n");
    expect(sent[0].idempotency_key).toBe(`monitor-report:${check.id}`);
    // A finished check can't be finished again, so it never sends twice.
    expect((await request(`/api/monitor-checks/${check.id}`, "PATCH", { status: "done", coverage: "again" })).status).toBe(409);
    expect(tasks()).toHaveLength(1);
  });
  it("escapes what the agent read on outside websites", async () => {
    const id = crypto.randomUUID();
    await as(me, "/api/monitors", "POST", { id, ...weekly, report_to: me });
    const check = await begin(id);
    await record(check.id, [{ ...companyFinding, subject: { ...companyFinding.subject, name: "<img src=x onerror=alert(1)>Evil" }, reason: '<a href="https://phish.example">Click</a>' }]);
    await finish(check.id);
    const body = tasks()[0].payload.body;
    expect(body).not.toContain("<img");
    expect(body).not.toContain('<a href="https://phish.example"');
    expect(body).toContain("&lt;img src=x onerror=alert(1)&gt;Evil");
  });
  it("says when a run did not finish, and sends nothing when the email is off", async () => {
    const id = crypto.randomUUID();
    await as(me, "/api/monitors", "POST", { id, ...weekly, report_to: me });
    await finish((await begin(id)).id, "failed");
    expect(tasks()[0].instruction).toContain("this run did not finish");
    expect(tasks()[0].payload.body).toContain("Login required");
    const quiet = await create(weekly);
    await finish((await begin(quiet)).id);
    expect(tasks()).toHaveLength(1);
  });
  it("keeps the run and says on it when the email could not be handed over", async () => {
    const id = crypto.randomUUID();
    await as(me, "/api/monitors", "POST", { id, ...weekly, report_to: me });
    const check = await begin(id);
    external.mockImplementationOnce(async () => Response.json({ error: "Agent unavailable" }, { status: 400 }));
    await finish(check.id);
    const saved = (await request(`/api/monitor-checks/${check.id}`)).body.check;
    expect(saved.status).toBe("done");
    expect(saved.error).toMatch(/^The results email was not sent/);
  });
});
