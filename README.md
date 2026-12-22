<picture>
  <source media="(prefers-color-scheme: dark)" srcset="readme-banner-dark.png" />
  <img src="readme-banner.png" alt="OpenProspector: find B2B leads and enrich them on your own provider keys, at vendor cost" width="100%" />
</picture>

# OpenProspector: The Open-Source Clay Alternative for Lead Enrichment

[![Deploy with Clawnify](https://app.clawnify.com/deploy-button.svg)](https://app.clawnify.com/deploy?repo=clawnify/OpenProspector)

Part of the [Clawnify v1 library](https://www.clawnify.com/v1/lead-generation?utm_source=github&utm_medium=readme&utm_campaign=OpenProspector): working internal apps you add to your workspace and adapt to your business.

Find B2B leads and enrich them with **your own provider keys** — at vendor cost, with no per-lead markup. An open-source app template provided by [Clawnify.com](https://clawnify.com).

Built with **React + Tailwind** on a **Hono API** and a **SQLite** database. Path-based routing, UUID keys, a dark mode that follows the OS, and a full OpenAPI surface so agents can drive it.

## See it in action

Conceptual UI illustrations of the app's main capabilities, with fictional example data. Open an image to see the details.

| Describe the buyer | Order your vendors |
|---|---|
| [![A conceptual ideal customer profile field being typed into, beside a list of searches](previews/sourcing.png)](previews/sourcing.png) | [![A conceptual email waterfall with a provider being moved up the list](previews/waterfall.png)](previews/waterfall.png) |
| **See who found it, and what it cost** | **Act on signals with proof** |
| [![A conceptual leads list where each email names the provider that found it, with a cache notice](previews/attribution.png)](previews/attribution.png) | [![A conceptual company signal with its evidence link and a Source this button](previews/signals.png)](previews/signals.png) |

## What Is It?

Lead-enrichment SaaS resells contact data. Clay, Apollo, and the newer AI prospecting tools buy credits wholesale from a handful of data vendors and charge you a marked-up per-lead price on top — typically **$0.10–$0.15 per lead**.

OpenProspector inverts that. You bring your own vendor keys, you pay the vendor directly, and the app does the part that actually carries the value: **orchestrating the waterfall**. Try the cheapest provider first, validate the result, fall through to the next one only if it missed, never buy the same person twice.

The savings are not theoretical:

| | Per-lead SaaS | OpenProspector (BYO key) |
|---|---|---|
| Cost per verified email | ~$0.12 | **~$0.02** |
| Re-checking a lead you already own | Full price again | **Free** (cached) |
| Where your contact data lives | Their cloud | Your database |
| Provider order | Fixed | Yours to configure |

> **Where this *doesn't* win.** Most vendors sell credits on a monthly floor — Findymail's entry plan is $99/mo for 5,000 credits. Below roughly **800 leads/month**, a usage-priced SaaS is genuinely cheaper. This template is for teams doing real volume.

## Signals

A signal is a search that repeats and records what it finds with its evidence.
You make one inside a list (**Add search**), and what it finds joins that list:

- **Companies or people:** describe who in your own words. Your agent researches
  the web; companies come with a search for who to contact there.

- **My LinkedIn posts:** one profile's recent and new posts.
- **Team posts:** posts from up to ten explicitly selected employee profiles.
- **Specific post:** one LinkedIn post URL, checked for newly observed engagement.
- **LinkedIn search:** posts and conversations matching a query.

A **Companies or people** search is a blank, source-neutral prompt for companies
or for people, chosen first. Each finding identifies a Company (verified domain)
or a Person (verified profile/bio URL, plus their company and its domain when
known, which the email lookup needs), as chosen, explains why it is a signal, and
links to supporting evidence. For example, a magazine article about a company is
evidence for a Company signal, not a standalone article result. There is no
separate required ICP field.

Describe your ICP for LinkedIn templates, and run once or repeat every day, week
or two weeks, on the weekday and at the time you choose, in your own time zone.
Tick "Email the results after each run" and the agent emails you what each run
found, or why it didn't finish. It only ever emails the person who turned it on.
The agent is the one named in Settings, or the only one there is;
otherwise you choose it. The first run starts immediately. Recurring work uses that agent's native
scheduler, with the full versioned procedure embedded in its prompt; no skill
installation on the agent is needed. The app must have access to the Clawnify
agents API and the selected agent must support app-created schedule receipts.

LinkedIn templates use the agent's existing logged-in browser and stop at login challenges,
access restrictions or rate limits. Checks are bounded to ten posts and 100
accessible engagements. Coverage is reported, not assumed complete. **Newly
observed is not necessarily newly posted**: previously inaccessible engagement
can appear later.

Custom prompts use the agent's available research tools and the requested
sources/time range (30 days when unspecified). Checks inspect up to 30 source
pages and record up to 100 findings. Company findings remain typed company
references; they are never added to Leads. Person findings become leads without
fabricating a LinkedIn URL. Custom
findings deduplicate by subject and evidence URL, not by the agent's wording.

Uncheck **Include existing engagement** to establish a hidden first-run
baseline. A failed check does not complete that baseline. Repeated sightings
are deduplicated per monitor; different people and comments remain distinct.
Findings retain evidence, ICP fit and outreach context, and a lead in a list shows
them under **Why**. A signal in a list adds the people it finds to the list as it
finds them; one in no list leaves its findings on **To review**, where **Add to
leads** is an explicit, idempotent review action. A signal never starts outreach.

Saved monitors can be rerun or paused. An optional end date blocks further
research and pauses the native schedule when it next attempts a check. Pausing
also blocks new findings if the agent is temporarily unreachable. Interrupting
a check closes it to writes but does not terminate the agent's session. An
uncertain dispatch is not automatically retried; inspect or interrupt it first.
**Edit** changes a saved monitor's name, who to look for, agent, frequency, end
date and how many new findings one run may record (10 in the form, up to 100;
the rest wait for the next run), and on a custom monitor that finds companies,
whether it finds who to contact there. Its schedule follows the edit. What a
LinkedIn monitor watches stays fixed, because its findings and baseline belong
to that profile, post or query: create another monitor to watch something else.
A custom monitor's prompt can be edited; whether it finds companies or people
stays fixed.

**Companies a signal finds.** For each company a custom monitor finds there is
one search, whichever monitors find it, for the person to contact there: the
owner of a small business by default, or whoever you describe in **Who to
contact**. Describe them in plain words, since the agent reads it: a role ("the
Creative Director") or a situation ("someone new in the job"). The agent adds
nobody rather than guess. With **Find who to contact at each company** on, the
default, each check hands its new companies to the agent in one task, and their
people join the lists the monitor feeds. Attaching such a monitor to a list also
searches the companies it already found, newest first, up to its per-check
limit. Off, its companies wait: **Find people** on a company finding opens that
search by hand, and the people found still join the monitor's lists. A custom
monitor made before this choice finds either kind, and searches companies only
while it feeds a list, until you set the switch in its settings.

**A company's inbox.** When the company's own site shows a general address
(info@, contact@, office@), the search keeps it too, as the company's inbox: no
name, verified by being on the site, never looked up. List members carry
`email_kind` (`person` or `inbox`), so a campaign written to named people can
leave inboxes out, and one written to companies can take only them. An agent can
post an email only for such an address; a person's comes from the waterfall.

Local tests require Node 22.13+ (`node:sqlite`). `pnpm test`, `pnpm typecheck`,
and `pnpm build` generate embedded procedures from
`skills/linkedin-signals/SKILL.md` (the four LinkedIn templates) and
`skills/custom-signals/SKILL.md` (custom monitors) before running. Both one-off
dispatch and new schedules attach the procedure selected by monitor kind.
Existing schedule snapshots are not rewritten automatically. Legacy custom
monitor ICP text remains available to the agent as additional instructions.

## Providers

Each field has its own independently-ordered waterfall. The order below is the shipping default; **you can reorder any of it in the UI**, and you should — the optimal order depends on which vendors you already pay for and how your ICP resolves.

The **Vendor grades it?** column is about the vendor's product, not about this repo: whether that vendor tells you its address is deliverable (✅ asserted, `graded` scored, ❌ neither). It is what the runner's "first verified result wins" rule reads. It is not a claim that anyone has checked our adapter.

That claim is worth stating separately, because there are two levels of it and they are easy to conflate:

- **Every** adapter is written against the vendor's published contract and covered by tests — a hit, a miss, a rejected key, and the eligibility gate that decides whether the vendor is called at all — and **every** endpoint is checked against the live vendor for host, path, API version and auth header (`LIVE_PROVIDER_CHECK`, below). Getting the mapping and the gate confused is what makes a waterfall either stop resolving or quietly keep spending.
- Those tests answer with a *fixture*, though, and a fixture transcribed from the docs by the same reading that wrote the adapter agrees with the adapter by construction. Only a real key settles it. **Proven against a live response so far: Findymail, Prospeo and Wiza** (both subjects). The rest are contract-accurate and unproven — if you hold a key for one, `LIVE_MAPPING_CHECK` below turns it into a checked one in a single command, and a correction is a welcome PR.

You are not relied on to run that, though. A vendor whose response we can no longer read does not fail quietly: when one answers, bills, and the adapter maps nothing out of it, the attempt is logged as **`unmapped`** with the charge intact, naming the vendor and saying the mapping is probably out of date. It is deliberately not a `miss` — a miss means the vendor has no record, which is normal and free; `unmapped` means it had one, you paid for it, and the bug is on our side of the wire. If you see one, please open an issue with the vendor and field: that row is how mapping drift gets found across a registry no single person holds every key for.

### Email waterfall

| # | Provider | Cost on a hit | Vendor grades it? | Needs |
|---|----------|---------------|-----------|-------|
| 1 | **Findymail** | 1 credit | ✅ | name + domain |
| 2 | **LeadMagic** | 1 credit | ✅ | name + domain/company |
| 3 | **Anymail Finder** | 1 credit, **only when valid** | graded | profile URL, or name + company |
| 4 | **Hunter** | 1 credit | graded (SMTP) | name + domain/company |
| 5 | **Skrapp** | 1 credit | graded (SMTP) | name + domain/company |
| 6 | **Tomba** | 1 credit | graded | name + domain/company |
| 7 | **Datagma** | 1 credit, **only when verified** | graded (SMTP) | name + domain/company |
| 8 | **Snov.io** | 1 credit, **only when found** | graded (SMTP) | first + last name + domain |
| 9 | **Surfe** | 1 credit, **only when found** | ✅ | profile URL, or name + domain/company |
| 10 | **Prospeo** | 1 credit | ✅ | profile URL, email, or name + company |
| 11 | **Wiza** | ~2 credits | graded | profile URL, email, or name + company |
| 12 | **RocketReach** | 1 credit, **only when found** | graded (SMTP) | profile URL, email, or name + company |
| 13 | **Apollo** | 1 credit | graded | profile URL, email, or name + company |
| 14 | **People Data Labs** | 1 match | ❌ dataset | profile URL, email, or name + company |
| 15 | **ContactOut** | 2 credits | graded | profile URL, email, or name + company |
| 16 | **Forager** | 1 credit | graded | profile URL |
| 17 | **Dropcontact** ⏳ | 1 credit, **only when found** | graded | profile URL, or name + domain/company |
| 18 | **Kaspr** | 1 credit | ❌ ungraded | profile URL + name |
| 19 | **Zeliq** ⏳ | as reported per call | graded | profile URL, or name + domain/company |

Positions 3–9 are grouped deliberately: **each of those vendors bills only when it actually returns an address**, so an attempt that misses costs nothing. A vendor that is free to try belongs ahead of one that charges whether or not it resolves. Apollo sits behind them because it charges on a match even when the address it returns is a `guessed` one.

⏳ marks a vendor that **answers by callback** rather than in the same request — see [Vendors that answer later](#vendors-that-answer-later). They sit at the end of the default order because a lead that reaches one waits for it; the in-band vendors get their turn first.

### Phone waterfall

| # | Provider | Cost on a hit | Needs |
|---|----------|---------------|-------|
| 1 | **Forager** | 1 credit | profile URL |
| 2 | **People Data Labs** | 1 match | profile URL, email, or name + company |
| 3 | **Datagma** | as reported per call | profile URL, email, or name + company |
| 4 | **Surfe** | 1 mobile credit, **only when found** | profile URL, or name + domain/company |
| 5 | **RocketReach** | 1 premium credit, **only when found** | profile URL, email, or name + company |
| 6 | **Kaspr** | 1 phone credit | profile URL + name |
| 7 | **LeadMagic** | 5 credits | profile URL **or work email** |
| 8 | **Wiza** | ~5 credits | profile URL, email, or name + company |
| 9 | **ContactOut** | 2 credits | profile URL, email, or name + company |
| 10 | **Prospeo** | 10 credits | profile URL, email, or name + company |
| 11 | **Apollo** ⏳ | 8 credits, **only when found** | profile URL, email, or name + company |
| 12 | **Zeliq** ⏳ | as reported per call (~10) | profile URL **or work email** |

Datagma prefers a **mobile** over a switchboard number and reports its own `creditBurn` on every call, so its real cost lands in the ledger rather than an assumed list price.

Phone credits cost meaningfully more than email — Prospeo prices a mobile at **10×** an email — which is why the phone waterfall runs deeper before giving up, and why ordering it well matters more.

**The phone waterfall runs on the email waterfall's output.** Most phone vendors key on a work email or a profile URL, not on a name and a domain, so a freshly sourced lead has nothing they can match. The runner therefore resolves email first and feeds the result forward as an input. Without that, several of the phone vendors could never run at all.

### Company waterfall

A third waterfall, on its own clock and its own vendor list. It resolves the **account**, not the person: industry, HQ city and country, the LinkedIn company page, the ticker for a listed company. It runs once per company domain and the result is stored, so enriching Stripe once serves every Stripe lead sourced afterwards, and it is trusted for **180 days** rather than the 90 a contact gets — a work email dies the day its owner changes job, an HQ city does not.

It exists because the LinkedIn Matched Audiences **company** upload asks for exactly those columns, and a people-sourcing app has none of them.

| # | Provider | Cost on a hit | Fills |
|---|----------|---------------|-------|
| 1 | **Apollo** | 1 credit, **only on a match** | everything, incl. ticker + zip |
| 2 | **Hunter** | 1 credit | everything, incl. ticker + zip |
| 3 | **Wiza** | 2 credits, **as reported per call** | everything, incl. ticker + zip |
| 4 | **RocketReach** | 1 credit | everything, incl. ticker + zip |
| 5 | **People Data Labs** | 1 match | everything, incl. ticker + zip |
| 6 | **Prospeo** | 1 credit, **only on a match**, free again for 90 days | no ticker, no zip |
| 7 | **LeadMagic** | 1 credit, **only when found** | no ticker, no zip |
| 8 | **Datagma** | as reported per call | no ticker |
| 9 | **Tomba** | 1 credit | no ticker |
| 10 | **Forager** | 1 credit | no ticker |
| 11 | **Findymail** | 1 credit, **only when found** | name, industry, page, city, state, country |
| 12 | **ContactOut** | 1 search credit per company found | name, industry, page, country |
| 13 | **Surfe** | 1 credit | no city, state or zip — HQ is one free-text line |
| 14 | **Snov.io** | 1 credit **per request, match or not** | name, industry, city, founded |
| 15 | **CompanyEnrich** | 1 credit; actual cost from response header | everything except an exact employee count |

**Apollo leads because its key works on the free plan** — the one vendor here you can turn on without buying anything — and it still fills every column.

**This waterfall fills gaps rather than stopping at the first answer**, and that is the one place it differs from the other two. Firmographic coverage is uneven by an order of magnitude: compare rows 1 and 14. If the first vendor to answer decided the record, whichever thin vendor you happened to rank highest would blank the rest of your export — and the store would then trust that half-empty row for six months. So each vendor's answer is merged into one record, earliest-in-order winning per field.

That does **not** mean paying every vendor for every company. The search stops the moment the four fields the upload and the UI actually read are filled — LinkedIn page, industry, city, country — so one full-coverage key still costs exactly one call. And each adapter declares what its vendor can return at all, so a vendor that could only re-buy what you already hold is skipped without being called, and logged as such. A ticker is never chased: most companies do not have one, and hunting it would spend a credit at every configured vendor on nearly every private company.

**Vendors with no company API.** Skrapp and Anymail Finder are person-only. Zeliq's documented API is three endpoints — credit balance, enrich phone, enrich email. Dropcontact returns company fields only bundled into a contact enrichment that requires a contact identifier. Kaspr keys every lookup on a person's profile URL. These are not roadmap items; there is nothing to wait for.

**CompanyEnrich.** [CompanyEnrich](https://companyenrich.com/) provides APIs for company and people research, including company profiles, search and lookalikes. Set `COMPANYENRICH_API_KEY` to use its [domain-enrichment API](https://docs.companyenrich.com/reference/get_companies-enrich) in the company waterfall. Settings can read the remaining balance through the free `/me` endpoint. The adapter uses `waitForEnrichment=false`: a domain without stored data returns a free miss and may become available after background enrichment, on a later run. Paid calls are not automatically retried; a transport failure records unknown credit usage in the attempt detail.

This adapter intentionally covers company firmographics only. OpenProspector's sourcing is agent-led, while its person waterfalls find email addresses and phone numbers; CompanyEnrich's professional-profile search is neither of those. Its employee fields are ranges, so they are not presented as exact headcounts. Workforce expansion costs extra and is not requested. Company search, lookalikes, people search/lookup, batch enrichment and extra fields beyond `CompanyRecord` remain available through the [CompanyEnrich API](https://docs.companyenrich.com/reference), outside this domain-based waterfall.

### Vendors that answer later

Not every vendor answers in the request that asked. There are two shapes, and the app handles each differently.

**Finished a few seconds later** (Wiza, Snov.io, Surfe, RocketReach). The vendor acknowledges the lookup with an id and completes it within seconds; the adapter polls that id in the same pass, with a hard cap of 25 seconds, so to the waterfall it is an ordinary in-band vendor. The trade is named in the code: a lookup that outruns the cap is a paid-for result we drop, and its id goes into the attempt log so it can be retrieved by hand.

**Delivered by webhook, minutes later** (Dropcontact, Zeliq, and Apollo's phone numbers). These vendors POST the result to a URL you give them, and there is nothing to poll. The waterfall **pauses** at that vendor: the lead is marked `waiting`, the position it stopped at is stored, and the vendor is handed a one-time callback URL (`/api/callbacks/{token}`, a fresh UUID per pause). When the callback lands, the answer is folded in exactly as if it had come back in-band — a verified hit ends the search and is cached, anything else moves on to the next vendor — and the remaining fields are resolved from there, with a resolved email still fed forward into the phone lookup. Each pause is also given a **10-minute timeout**, delivered by the platform queue: a vendor that never calls back is logged as an `error` naming it, and the waterfall continues. A run stays `enriching` while any of its leads is waiting, and is marked done by whichever callback settles the last one.

Two consequences worth knowing. A deferred vendor placed *early* in a waterfall makes every lead that reaches it wait, which is why the defaults put them last. And the callback URL is built from the app's own origin, so on a local `pnpm dev` no vendor can reach it: deferred vendors are then skipped with an `error` saying so, rather than parking leads that will never resume.

### Not shipped

| Provider | Why |
|----------|-----|
| Bytemine | Shipped once, now parked. `api.bytemine.ai` is a CNAME onto an AWS API Gateway custom domain that stopped serving TLS for that hostname on 2026-09-01: against the same IP in the same second, the gateway's own SNI name completes a TLS 1.3 handshake while `api.bytemine.ai` gets alert 40. Server-side and client-independent, reproduced from three TLS stacks, and still failing the same way on 2026-09-02. The adapter and its tests are kept, so reviving it is one line once the handshake works again. |

### Adding your keys

On Clawnify, add each key in the dashboard under **Settings → Environment variables**. The name has to match exactly: the app's **Settings** screen lists every provider with the variable name it reads (`FINDYMAIL_API_KEY`, `TOMBA_API_KEY`, …). A new key takes effect the next time the app is deployed. Running locally, the same names go in `.dev.vars` (see [Quickstart](#quickstart)).

### Keys that are not a plain token

- **Forager** puts the account id in the URL path, so its secret is stored as `FORAGER_API_KEY=accountId:apiKey`.
- **Tomba** authenticates with two headers (`X-Tomba-Key` and `X-Tomba-Secret`), so its secret is stored as `TOMBA_API_KEY=key:secret`.
- **Snov.io** uses OAuth client credentials, so its secret is stored as `SNOV_API_KEY=clientId:clientSecret`; the app mints and caches the short-lived bearer token itself.
- Every other vendor takes an opaque key. The settings screen shows each provider's variable name, and for the three above, the value's shape underneath it.

### What the vendor's plan has to include

Buying a key is not always the same as unlocking the API. The ones that bite: **Snov.io** and **LeadMagic** give no API access on the free tier; **Surfe** lists the API only on its Enterprise plan; **Kaspr** opens the API from its Starter plan; **Wiza** sells API credits separately from plan credits. The `.dev.vars.example` file carries the current notes.

### Adding a provider

An adapter is one file. Implement `EnrichProvider` in `src/server/providers/`, add it to `REGISTRY`, and it appears in the UI with its own key field and reorder controls:

```ts
export const MyProvider: EnrichProvider = {
  id: "myvendor",
  label: "My Vendor",
  fields: ["email"],
  secretName: "MYVENDOR_API_KEY",   // never a literal key in app code
  signupUrl: "https://myvendor.com/api-keys",
  requirements: () => ["fullName", "domain"],
  async find(field, input, apiKey) { /* → EnrichResult */ },
};
```

A vendor that delivers by webhook declares the fields it defers and maps the delivery:

```ts
  deferred: ["email"],
  async find(field, input, apiKey, ctx) {
    // start the lookup with ctx.callbackUrl, then:
    return { outcome: "pending", value: null, verified: false, creditsUsed: 0, requestId };
  },
  parseCallback(field, body) { /* the POSTed body → EnrichResult */ },
```

Adapters are pure request/response wrappers with no app coupling — no database, no caching, no ordering logic. The runner owns all of that, including the pause and resume around a deferred vendor, which is what keeps the registry cheap to extend.

## How a Search Runs

Sourcing and enrichment are deliberately different jobs, and this app only does one of them.

1. **You describe an ICP** — "marketing agencies in Amsterdam, reach the creative director".
2. **Your agent sources.** The app hands the search to your agent, which researches the live web — maps and review sites, job boards, funding news, professional profiles — and posts back a named person, a company domain, and *one line of evidence* for why each lead qualifies. That work needs judgment and a real browser, so it does not run inside the app.
3. **The app enriches.** Every sourced lead goes through the provider waterfall below to resolve a verified email or phone, on your keys, at vendor cost.
4. **You export.** CSV, or a POST to your CRM or sequencer.

Progress shows up on the search itself — sourcing, enriching, done — including a **stalled** state if the agent stops reporting, so a search that died is never mistaken for one still working.

**Searches** on the Leads page lists the one-off searches you started there; they run once. For leads that keep coming, add a search to a list. The searches that start by themselves show where they come from: a list's re-runs on the list, and the search for the people at a company a signal in no list found on **To review**, under that company. Leads opened from a company's **people to contact** shows a pill naming the company, with a way back to every lead.

If the app can't reach your agent, it hands you the brief to paste into your agent's chat instead. The search is saved either way, and can be retried.

### Starting from a Sales Navigator list

Already built the list in Sales Navigator? Switch the search card to **Sales Navigator list** and paste a lead search, saved search or lead list. Your agent opens it in its own browser, signed in to your Sales Navigator seat, and exports each person's name, title, location and lead link, plus their company's website, industry, headcount, headquarters and LinkedIn page.

- **Find work emails** runs the email waterfall once the list is in. These exports look up emails only, never phone numbers.
- Without it, the export uses no credits. The company details come from the list itself, so the LinkedIn company audience export is filled either way.
- One search exports at most 2,500 people, which is all Sales Navigator pages through. A bigger search is exported up to that and the search says so.
- The app never calls LinkedIn itself. The agent stops if LinkedIn asks it to sign in, solve a CAPTCHA or slow down. Automated reading of Sales Navigator is against LinkedIn's terms, so keep exports to lists you need, and know that the risk sits with the seat being used.

## Lists

Lists are the app's home page. A list is where leads collect for outreach: it
holds the searches that fill it, and a campaign can take a few new leads from it
every day. Its page is its leads, with the searches that fill it above them.

- **Searches.** An empty list opens on **Who should this list find?**:
  companies or people, in your own words (a signal). **Add search** also offers
  LinkedIn engagement, a Sales Navigator list, or a search or signal you already
  have. A signal adds the people it finds without the usual review, since adding
  it to the list is that review; companies never join, their people do. You can
  also select leads on the Leads page and add them by hand. Someone is in a list
  once: a second lead with the same profile, or the same name at the same
  domain, is left out.
- **Each search repeats on its own.** A signal keeps its own repeat (once, every
  day, week or two weeks), and an edit to it applies in every list it feeds. A
  described profile or a Sales Navigator export repeats as set on its row in the
  list, each run handed to your agent as a new run; **Run now** runs it at once.
  A re-run that fails or stops reporting holds that search until you look at it,
  rather than handing the same work to a broken agent again. A list has no
  schedule of its own: one that had one (before searches had their own) passes it
  to each of its searches the first time it is read.
- **Email lookups, capped per day.** A new list asks how many emails it may look
  up a day. New leads without an email are then looked up on their own: emails
  only, from the cache when it has them, and never twice, at most that many per
  UTC day. Leave it empty and it follows demand: the sum of what the campaigns
  reading the list take a day. With neither, nothing is bought on its own, and
  its leads say **Not looked up**. Phones are never bought automatically.
- **Why and found by.** Each lead in a list shows the evidence for why it fits
  and which search found it.
- **To review.** A signal that feeds no list leaves its findings on **To review**,
  shown in the menu only when something waits there: add a person to Leads, find
  people at a company, or put the signal in a list.
- **Campaigns read them.** An outreach app in the same workspace, such as OpenSequence, registers as a reader of a list with how many people a day it takes, then reads the people who have a verified email, oldest first (`GET /api/lists/{id}/members?email_verified=true`).

## How the Waterfall Works

1. **Cache first.** A normalized `(field, name, domain)` key is checked before any vendor call. A hit costs nothing.
2. **Skip what can't help.** Providers with no API key, or missing the inputs they need, are skipped without spending — and *recorded* as skipped, so you can see exactly why coverage looked thin.
3. **First verified result wins.** An unverified value is kept as a fallback but does **not** stop the search, and is never cached — so a better-configured waterfall can retry it later.
4. **Everything is logged.** Every attempt writes provider, outcome, credits, and latency to an append-only ledger. "Why did this lead resolve this way, and what did it cost?" is always answerable.

Cached values expire after **90 days**. Contact data decays as people change jobs, and an unbounded cache would serve confidently-"verified" dead addresses straight into your bounce rate.

## Features

- **Agent-run sourcing** — describe an ICP and your agent researches the live web; progress and failures surface on the search
- **Configurable waterfalls** — independent provider order per field, editable in the UI
- **Enrichment cache** — never buy the same contact twice, with a staleness cap
- **Cost ledger** — per-provider outcome and credit breakdown; spend is read back from the ledger, so a crashed job can't under-report
- **Provider attribution** — every enriched cell shows which vendor produced it
- **CSV import** — bring a list you already have; column headers are matched loosely
- **Lists that keep filling**: searches and signals feed a list, its searches run again on a schedule, and new people's emails are looked up up to a daily cap
- **LinkedIn Matched Audiences export** — contact and company lists in exactly the header shape Campaign Manager expects, so an enriched search becomes an ad audience without a spreadsheet in between
- **Batch enrichment** — large lists process as chained background jobs, safe against redelivery
- **Full OpenAPI** — `/api/openapi.json` and `/llms.txt` for agent-driven use
- **Dark mode** that follows the OS

## What This Deliberately Does Not Do

**It does not email prospects.** No sequencer, no SMTP, no "enroll 20 leads" button — not even bring-your-own. The only email it sends is a search's results, to the person on your team who turned that on.

That is a considered decision, not a missing feature. Cold-email sending at volume is a deliverability and compliance problem (CAN-SPAM, GDPR) that belongs in a tool you have configured, warmed, and are accountable for. OpenProspector's job ends at a verified, attributed contact record; export it to your CRM or your own sequencer and send from there.

## Quickstart

```bash
git clone https://github.com/clawnify/OpenProspector.git
cd open-prospector
pnpm install

cp .dev.vars.example .dev.vars   # add whichever provider keys you have
pnpm dev                          # UI on :5175, API on :8789
```

Every provider is optional. With no keys at all the app still runs — the waterfall records `unconfigured` for each vendor so you can see what a key would buy you.

`pnpm dev` applies `src/server/schema.sql` to your local database as it stands, which creates new tables but cannot add a column to an existing one. If it stops with `no such column` after you pull an update, your local database predates that column: delete `.wrangler/state` and start again. (A deployed app is unaffected: the platform adds new columns on deploy.)

```bash
pnpm test        # waterfall ordering, eligibility, cache and TTL behaviour
pnpm typecheck
pnpm build

# Opt-in, and not part of CI: calls every adapter against the real vendor with a
# deliberately invalid key. Spends nothing, and proves the half a stubbed test
# cannot see: that the host, path, API version and auth header are right, rather
# than only that the response mapping is.
LIVE_PROVIDER_CHECK=1 pnpm test

# The other half, and the one that costs money: calls every adapter you hold a
# key for against the real vendor and checks what came back was actually
# *mapped* — a hit that filled no field, or filled one the adapter never
# declared, is the bug a fixture written from the same misreading cannot catch.
# The company half needs no setup; the person half needs a lead to look up, and
# skips without one.
set -a; source .dev.vars; set +a          # the keys the probe should exercise
LIVE_MAPPING_CHECK=1 pnpm vitest run src/server/providers/mapping.test.ts

# Add a lead and the person adapters join in. Without it only the company half
# runs, because no real person belongs hardcoded in a public repo that would
# then look them up at fourteen contact-data vendors.
LIVE_MAPPING_LEAD="Ada Lovelace,stripe.com" \
LIVE_MAPPING_CHECK=1 pnpm vitest run src/server/providers/mapping.test.ts
```

## API

All list endpoints are paginated (`?page=`, `?limit=`, max 100) and searchable — no endpoint returns an unbounded collection.

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/api/providers?credits=true` | Registry, configuration state, remaining balances |
| `PUT` | `/api/waterfall/{field}` | Set provider order for `email` or `phone` |
| `POST` | `/api/runs` | Start a search from an ICP description |
| `POST` | `/api/runs/sales-navigator` | Start an export of a Sales Navigator people search or lead list, optionally with work emails |
| `GET` | `/api/runs`, `/api/runs/{id}` | List runs; one run with live credit spend |
| `POST` | `/api/runs/{id}/enrich` | Queue enrichment for a run's pending leads |
| `POST` | `/api/leads` | Import leads (CSV or an existing list) |
| `GET` | `/api/leads`, `/api/leads/{id}` | List leads; one lead with its attempt log |
| `POST` | `/api/leads/{id}/enrich` | Queue enrichment for one lead (`?refresh=true` to re-buy). Returns `202`; poll `/api/leads/{id}` until it leaves `running`. `stale: 1` on a `running` lead means its pass was cut off, and calling this again re-runs it |
| `POST` | `/api/leads/{id}/next-provider` | Replace a found email with one from the next provider that has not answered; the old one is kept in `email_older` |
| `PATCH` | `/api/leads/{id}` | Correct a lead's fields; a changed email or phone keeps the value it replaces |
| `DELETE` | `/api/leads/{id}` | Delete a lead; what it cost stays in the ledger, and a later search can find the person again |
| `POST` | `/api/callbacks/{token}` | Where deferred vendors deliver; the token is minted per pause and dies with it |
| `GET` | `/api/export/leads.csv` | Download leads as CSV (bounded; page with `offset`) |
| `GET` | `/api/export/leads.csv?format=linkedin-contacts` | LinkedIn Matched Audiences **contact** list |
| `GET` | `/api/export/leads.csv?format=linkedin-companies` | LinkedIn Matched Audiences **company** list, deduplicated |
| `POST` | `/api/export/push` | POST leads to a CRM, sequencer, or webhook you control |
| `GET` | `/api/lists`, `/api/lists/{id}` | Lists with their counts and daily lookup cap; one list with its sources and readers |
| `GET` | `/api/lists/{id}/members` | The people in a list, oldest first; `?email_verified=true` for verified emails only |
| `PUT`, `DELETE` | `/api/lists/{id}/consumers/{key}` | Read a list (or stop), saying how many people a day you take |
| `POST` | `/api/lists/{id}/members` | Add people to a list by hand |

**Push safety.** The destination is caller-supplied, so it is validated before anything is sent: **https only**, public hosts only (loopback, private ranges, carrier-grade NAT, IPv6 unique/link-local, `.local`/`.internal`, and cloud metadata addresses are all refused), hop-by-hop and `Host` headers stripped, header-injection attempts dropped, and **redirects refused rather than followed** — a permitted host must not be able to bounce your contact data onward.

<!-- clawnify:access:start -->
## Sign-in and access

On [Clawnify](https://clawnify.com), sign-in, access and roles are run by the platform, not written into this app: they are the code where one mistake exposes your data.

- **One sign-in for every app.** Your team signs in to Clawnify once. This app has no login page, password reset or user table of its own.
- **Private by default.** Only your workspace's members and agents can open it. Every other request is refused before it reaches the app's code. Owners can require two-factor sign-in.
- **People and roles.** Each request carries the verified person (`user(c)` from `@clawnify/app`), and `members(env)` (0.4.20 and later) lists the workspace with names, photos and roles. `hasRole(c, "admin")` keeps an action to admins on Team plans and above.
- **Public only where declared.** As shipped, `clawnify.json` opens these paths to anyone under `api.public_routes`: `/api/jobs/enrich` (POST), `/api/jobs/enrich-lead` (POST), `/api/jobs/sweep-pending` (POST), `/api/jobs/list-tick` (POST) and 1 more. Everything else stays private.

Running this app outside Clawnify? There is no sign-in in the code, so put your own in front of it. [How access works](https://docs.clawnify.com/concepts/apps/#who-can-open-your-app)
<!-- clawnify:access:end -->

## License

MIT — see [LICENSE](LICENSE).
