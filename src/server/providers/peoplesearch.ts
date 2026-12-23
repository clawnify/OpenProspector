// PeopleSearch.im adapter.
//
// Contract from https://peoplesearch.im/openapi.json (one endpoint, the lookup is named in the body):
//   POST /api/v1/tools { tool: "work-email-finder", input: { firstname, lastname, domainOrCompany } }   2 credits
//   POST /api/v1/tools { tool: "linkedin-email-finder", input: { url } }                                3 credits
//   POST /api/v1/tools { tool: "email-verifier", input: { email } }                                     1 credit
//        -> { ok, result: { found, miss?, message?, verdict?, profile?: { email, emailStatus, emailCertainty } }, balance }
//   GET  /api/v1/credits -> { ok, balance }
//   Auth: Authorization: Bearer <key>
//
// A lookup that finds nothing is refunded, so a miss costs 0. `miss` says which kind of nothing it was; the one worth
// knowing is "unconfirmed": an address that accepts mail but carries nothing of the person's name. The vendor does not
// charge for it and does not call it theirs, so neither does this adapter: it is a miss, with the reason in the log.
//
// `emailCertainty` grades the mailbox: ultra_sure, very_sure, sure or probable. Only "probable" is below what the runner
// should stop on, so that one is a hit without `verified`, kept as the fallback.
//
// A lookup that could not finish (slow or down) answers 503, never "nothing found", so it stays an error here and the
// waterfall moves on without recording that the person has no email.

import type { CreditBalance, EnrichField, EnrichProvider, EnrichResult, InputRequirement } from "./types";
import { ineligible, miss, nameParts, statusOutcome, vendorFetch } from "./vendor";

const BASE = "https://peoplesearch.im/api/v1";

interface ToolBody {
  error?: string;
  message?: string;
  result?: {
    found?: boolean;
    miss?: string;
    message?: string;
    verdict?: string;
    profile?: { email?: string | null; emailStatus?: string; emailCertainty?: string | null } | null;
  } | null;
}

function runTool(tool: string, input: Record<string, string>, apiKey: string) {
  return vendorFetch(`${BASE}/tools`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: { tool, input },
  });
}

/** A refused call, with the vendor's own sentence when it sent one: its 429 says whether an hour or a purchase helps. */
function failed(status: number, body: ToolBody | null): EnrichResult {
  const { outcome, detail } = statusOutcome(status, "PeopleSearch.im");
  const said = status === 429 || status === 503 ? body?.message : undefined;
  return { outcome, value: null, verified: false, creditsUsed: 0, detail: said || detail };
}

export const PeopleSearchProvider: EnrichProvider = {
  id: "peoplesearch",
  label: "PeopleSearch.im",
  fields: ["email"],
  secretName: "PEOPLESEARCH_API_KEY",
  signupUrl: "https://peoplesearch.im/developers#api-keys",

  requirements(_field: EnrichField): InputRequirement {
    return [
      ["linkedinUrl", "fullName"],
      ["linkedinUrl", "domain", "company"],
    ];
  },

  async find(field, input, apiKey): Promise<EnrichResult> {
    if (field !== "email") return ineligible("PeopleSearch.im resolves email only");

    // By name first: it costs a credit less than reading the profile, and needs both halves of the name.
    const name = nameParts(input);
    const employer = input.domain || input.company;
    const byName = Boolean(name && employer);
    if (!byName && !input.linkedinUrl) return ineligible("Needs a first and last name with a domain or company, or a profile URL");

    const { status, body } = byName
      ? await runTool("work-email-finder", { firstname: name!.first, lastname: name!.last, domainOrCompany: employer! }, apiKey)
      : await runTool("linkedin-email-finder", { url: input.linkedinUrl! }, apiKey);

    const answer = body as ToolBody | null;
    if (status < 200 || status >= 300) return failed(status, answer);

    const result = answer?.result;
    if (!result?.found) return miss(result?.message || "No record found");

    const creditsUsed = byName ? 2 : 3;
    const email = result.profile?.email;
    if (!email) {
      return { outcome: "unmapped", value: null, verified: false, creditsUsed, detail: "PeopleSearch.im reported a find, but no email could be read from it" };
    }
    const certainty = result.profile?.emailCertainty ?? "";
    return { outcome: "hit", value: email, verified: ["ultra_sure", "very_sure", "sure"].includes(certainty), creditsUsed };
  },

  async verify(value, apiKey): Promise<EnrichResult> {
    const { status, body } = await runTool("email-verifier", { email: value }, apiKey);
    const answer = body as ToolBody | null;
    if (status < 200 || status >= 300) return failed(status, answer);
    // deliverable, undeliverable, risky or unknown. An answer that settles nothing is refunded by the vendor.
    const verdict = answer?.result?.verdict ?? "unknown";
    const verified = verdict === "deliverable";
    return {
      outcome: verified ? "hit" : "miss",
      value: verified ? value : null,
      verified,
      creditsUsed: answer?.result?.found ? 1 : 0,
      detail: verified ? undefined : `Address is ${verdict}`,
    };
  },

  async credits(apiKey): Promise<CreditBalance> {
    const { status, body } = await vendorFetch(`${BASE}/credits`, { headers: { Authorization: `Bearer ${apiKey}` } });
    const balance = (body as { balance?: number } | null)?.balance;
    return { remaining: status >= 200 && status < 300 && typeof balance === "number" ? balance : null };
  },
};
