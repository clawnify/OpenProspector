import { z } from "zod";

export const MONITOR_TEMPLATES = [
  { id: "own", title: "My LinkedIn posts", description: "Find relevant people engaging with your recent and new posts.", label: "Your LinkedIn profile URL", placeholder: "https://www.linkedin.com/in/your-profile" },
  { id: "team", title: "Team posts", description: "Follow engagement on posts from selected employees.", label: "Employee profile URLs (one per line, up to 10)", placeholder: "https://www.linkedin.com/in/colleague" },
  { id: "post", title: "Specific post", description: "Keep checking one post for new comments, mentions and reactions.", label: "LinkedIn post URL", placeholder: "https://www.linkedin.com/posts/…" },
  { id: "query", title: "LinkedIn search", description: "Find relevant posts and conversations using a search query.", label: "Search query", placeholder: "looking for a marketing agency" },
] as const;
export const CUSTOM_MONITOR = { id: "custom", title: "Start from scratch", description: "Write your own prompt. Each finding identifies a person or company, with a reason and supporting evidence.", label: "Prompt", placeholder: "Describe what to look for, which people or companies matter, and why a finding would be relevant." } as const;
export type MonitorKind = typeof MONITOR_TEMPLATES[number]["id"] | "custom";

export function linkedinUrl(value: string, kind: "profile" | "post"): boolean {
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || u.username || u.password || u.port) return false;
    if (kind === "post" && u.hostname === "lnkd.in") return /^\/\S+$/.test(u.pathname);
    if (!["linkedin.com", "www.linkedin.com"].includes(u.hostname)) return false;
    return kind === "profile" ? /^\/in\/[^/]+\/?$/.test(u.pathname) :
      /^\/(posts\/[^/]+|feed\/update\/urn:li:[^/]+)\/?$/.test(u.pathname);
  } catch { return false; }
}

/** An IANA time zone this runtime knows, such as Europe/Amsterdam. */
export function knownTimeZone(value: string): boolean {
  try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; }
}

export const MonitorInput = z.object({
  name: z.string().trim().min(1).max(100),
  kind: z.enum(["own", "team", "post", "query", "custom"]),
  source: z.string().trim().min(3).max(2500),
  icp: z.string().trim().max(1000).default(""),
  server_id: z.string().uuid(),
  frequency: z.enum(["once", "daily", "weekly", "biweekly"]),
  /**
   * When a repeating search runs: the time of day in `tz`, and for a weekly
   * or two-weekly one the weekday (0 = Sunday). All three absent on a search
   * saved before it could choose, which repeats from when it was saved.
   */
  day: z.number().int().min(0).max(6).optional(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a time such as 08:00.").optional(),
  tz: z.string().max(100).refine(knownTimeZone, "Unknown time zone.").optional(),
  /** Who gets an email after each run. Only the person saving it can put their own address here. */
  report_to: z.string().trim().toLowerCase().email().max(254).nullable().optional(),
  include_existing: z.boolean(),
  ends_at: z.string().datetime().nullable(),
  /** New findings a check may record; the rest wait for the next check. */
  max_per_check: z.number().int().min(1).max(100).default(25),
  /** Who to look for at a company it finds, when the search opened for it runs. */
  who_to_contact: z.string().trim().max(300).default(""),
  /**
   * Custom signals: what each finding is. A LinkedIn signal finds people. Absent
   * on a custom signal saved before the choice existed, which records either.
   */
  finds: z.enum(["companies", "people"]).optional(),
  /**
   * Custom signals that find companies: open a search for who to contact at
   * each new company it finds. Absent on one saved before the choice existed,
   * which searches only while it feeds a list.
   */
  find_contacts: z.boolean().optional(),
}).strict().superRefine((v, ctx) => {
  if (v.kind !== "custom" && v.icp.length < 3)
    ctx.addIssue({ code: "custom", path: ["icp"], message: "Describe who we should look for." });
  if (v.kind !== "custom" && (v.finds !== undefined || v.find_contacts !== undefined))
    ctx.addIssue({ code: "custom", path: ["finds"], message: "Only a custom signal chooses what it finds: a LinkedIn signal finds people." });
  if (v.finds === "people" && v.find_contacts !== undefined)
    ctx.addIssue({ code: "custom", path: ["find_contacts"], message: "A signal that finds people has nobody else to look for." });
  const timed = v.time !== undefined || v.tz !== undefined || v.day !== undefined;
  if (timed && v.frequency === "once")
    ctx.addIssue({ code: "custom", path: ["time"], message: "A search that runs once has no day or time to repeat on." });
  else if (timed && (v.time === undefined || v.tz === undefined))
    ctx.addIssue({ code: "custom", path: ["time"], message: "Choose a time and a time zone." });
  else if (timed && v.frequency === "daily" && v.day !== undefined)
    ctx.addIssue({ code: "custom", path: ["day"], message: "A daily search runs every day: leave the day out." });
  else if (timed && v.frequency !== "daily" && v.day === undefined)
    ctx.addIssue({ code: "custom", path: ["day"], message: "Choose the day of the week it runs." });
  const sources = v.source.split(/\s+/);
  if (v.kind === "post" && !linkedinUrl(v.source, "post"))
    ctx.addIssue({ code: "custom", path: ["source"], message: "Enter an HTTPS LinkedIn post URL or lnkd.in short link." });
  if ((v.kind === "own" && (sources.length !== 1 || !linkedinUrl(v.source, "profile"))) ||
      (v.kind === "team" && (sources.length > 10 || !sources.every(s => linkedinUrl(s, "profile")))))
    ctx.addIssue({ code: "custom", path: ["source"], message: "Use LinkedIn /in/ profile URLs: one for your posts, up to 10 for team posts." });
  if (v.kind === "query" && v.source.length > 500)
    ctx.addIssue({ code: "custom", path: ["source"], message: "Keep the query under 500 characters." });
});
export type MonitorConfig = z.infer<typeof MonitorInput>;
/**
 * What an existing monitor lets you change. What it watches (`source` on the
 * LinkedIn templates) stays fixed, because its findings and its first-check
 * baseline belong to that profile, post or query. A custom monitor's source is
 * its research prompt, so it can change. What a custom monitor finds stays
 * fixed too, so its findings stay one kind; whether it looks for who to
 * contact at the companies can change.
 */
export const MonitorEdit = MonitorInput.innerType()
  .pick({ name: true, icp: true, server_id: true, frequency: true, day: true, time: true, tz: true, report_to: true, ends_at: true, max_per_check: true, who_to_contact: true, find_contacts: true })
  .extend({ source: MonitorInput.innerType().shape.source.optional() }).strict();
export type MonitorEditInput = z.infer<typeof MonitorEdit>;
export interface Monitor extends MonitorConfig {
  id: string; active: boolean; schedule_id: string | null;
  schedule_error: string | null; created_at: string;
  last_check: { id: string; status: string; error: string; updated_at: string; coverage: string } | null;
  /** How many lists it feeds. */
  lists_fed: number;
}
/** Whether it looks for who to contact at each new company it finds, by itself. */
export function findsContacts(m: Pick<Monitor, "kind" | "finds" | "find_contacts" | "lists_fed">): boolean {
  if (m.kind !== "custom" || m.finds === "people") return false;
  // Saved before the choice existed: while it feeds a list.
  return m.find_contacts ?? m.lists_fed > 0;
}

export const ObservationInput = z.object({
  person_name: z.string().trim().min(1).max(200),
  profile_url: z.string().max(500).refine(v => linkedinUrl(v, "profile"), "Use a LinkedIn profile URL"),
  post_url: z.string().max(700).refine(v => linkedinUrl(v, "post"), "Use a LinkedIn post URL"),
  source_url: z.string().max(1000).refine(v => linkedinUrl(v, "post"), "Use a LinkedIn evidence URL"),
  engagement: z.enum(["comment", "mention", "reaction", "author"]),
  quote: z.string().trim().max(1000).default(""),
  company: z.string().trim().max(200).default(""),
  domain: z.string().trim().max(200).default(""),
  occurred_at: z.string().datetime().nullable(),
  why_fit: z.string().trim().min(1).max(1000),
  outreach_context: z.string().trim().min(1).max(1000),
}).strict().superRefine((v, ctx) => {
  if (v.engagement === "reaction" && v.quote)
    ctx.addIssue({ code: "custom", path: ["quote"], message: "A reaction has no quote." });
  if (["comment", "mention"].includes(v.engagement) && !v.quote)
    ctx.addIssue({ code: "custom", path: ["quote"], message: "Include the exact comment or mention text." });
});
const WebUrl = z.string().trim().max(1000).url().refine(value => {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}, "Use an HTTP(S) URL without credentials");
/** Parts of one company's website, never a company of their own. */
const SITE_PARTS = new Set(["www", "www1", "www2", "m", "shop", "store", "stores", "location", "locations",
  "career", "careers", "job", "jobs", "about", "info", "blog", "news", "press", "media", "investor", "investors", "ir"]);
/** What comes before a country code when it is not a company's name: `news.co.uk` is a whole domain. */
const SECOND_LEVEL = /^(?:ac|co|com|edu|firm|gen|gob|gouv|gov|govt|ind|info|ltd|me|ne|net|nom|or|org|plc|sch|web)\.[a-z]{2}$/;
/**
 * The company's own domain, for one named by a part of its site: an agent that
 * read the store finder says `locations.acme.com`, and one that read the home
 * page `acme.com`. Any other subdomain stays, since it can be a company of its
 * own: many small ones live at `theirname.a-site-builder.com`.
 */
export function companyDomain(host: string): string {
  const [first, ...rest] = host.split(".");
  const parent = rest.join(".");
  if (rest.length < 2 || !SITE_PARTS.has(first) || (first !== "www" && SECOND_LEVEL.test(parent))) return host;
  return companyDomain(parent);
}
const CompanyDomain = z.string().trim().toLowerCase().max(253)
  .regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/, "Use the verified company domain, without a URL path")
  .transform(companyDomain);
export const CustomObservationInput = z.object({
  kind: z.literal("custom"),
  subject: z.discriminatedUnion("type", [
    // Company and domain are what an email lookup needs; without them the
    // person becomes a lead nobody can find an address for.
    z.object({ type: z.literal("person"), name: z.string().trim().min(1).max(200), profile_url: WebUrl,
      company: z.string().trim().max(200).optional(), domain: CompanyDomain.optional() }).strict(),
    z.object({ type: z.literal("company"), name: z.string().trim().min(1).max(200), domain: CompanyDomain }).strict(),
  ]),
  source_url: WebUrl,
  summary: z.string().trim().min(1).max(1000),
  reason: z.string().trim().min(1).max(1000),
  occurred_at: z.string().datetime().nullable(),
}).strict();
export const SignalObservationInput = z.union([ObservationInput, CustomObservationInput]);
/** The search opened for the company a finding names, if there is one. */
export interface CompanySearch { id: string; status: string; error: string; lead_count: number; stale: number }
export type Observation = z.infer<typeof SignalObservationInput> & {
  id: string; monitor_id: string; observed_at: string; lead_id: string | null;
  /** Company findings only. Shared by every finding of that company. */
  search: CompanySearch | null;
};
