---
slug: demo-ware
title: Demo-ware — why AI projects die between the demo and Monday
tags: lessons, evals, process
excerpt: The demo worked. On Monday nothing ran. Here is the failure pattern, the five things every demo leaves out, and the checks that separate a demo from a production agent.
status: draft
cover_image_key: (set after upload via /admin/writing editor)
cover_alt: Diagram card with two paths side by side, the demo path ending at a slide and the production path ending at a feature flag
---

The demo went well. The agent read a tenant email, found the right lease clause, drafted a reply and opened a work order. Everyone in the room nodded. Someone asked when it could go live.

Then nothing happened. Three weeks later the pilot is "being evaluated." Two months later nobody mentions it. The vendor has moved on to the next demo.

We have a name for this: **demo-ware**. AI that dazzles in a meeting and never runs on Monday.

It is the most common way AI projects die. [IDC research reported by CIO.com](https://www.cio.com/article/3850763/88-of-ai-pilots-fail-to-reach-production-but-thats-not-all-on-it.html) in March 2025 found that 88% of AI proofs of concept didn't make it to wide-scale deployment: for every 33 a company launched, four reached production. [Gartner predicts](https://www.gartner.com/en/newsroom/press-releases/2025-06-25-gartner-predicts-over-40-percent-of-agentic-ai-projects-will-be-canceled-by-end-of-2027) that over 40% of agentic AI projects will be canceled by the end of 2027, citing escalating costs, unclear business value or inadequate risk controls. And in [LangChain's State of Agent Engineering survey](https://www.langchain.com/state-of-agent-engineering), quality is the biggest barrier to getting agents into production.

None of those numbers say the models are bad. They say the gap between a demo and a running system is wider than buyers are told.

## The failure pattern

Demo-ware follows the same arc almost every time.

1. Someone picks a handful of examples. Sometimes the buyer, usually the vendor.
2. The demo runs those examples. They work, because the system was tuned on them.
3. The buyer asks for a pilot. The pilot meets real data: forwarded email chains, a photo instead of a description, a tenant who writes in Spanish, a work order for a unit that was renumbered last year.
4. Quality drops. Nobody can say by how much, and nobody owns fixing it.
5. The pilot stalls. It is never killed. It just stops being mentioned.

Step four is the one that matters. The project doesn't die because the agent made mistakes. Every agent makes mistakes. It dies because nobody built a way to see the mistakes, measure them or contain them.

## Why demos lie

A demo isn't dishonest on purpose. It is dishonest by construction: it exists to show the system at its best. Five things are missing from almost every one.

### 1. It runs the happy path

The demo ticket is clean. One issue, one unit, a clear request. Real tenant tickets aren't. A single email can report a leak, dispute a late fee and ask about a renewal. A demo that handles one clean ticket tells you nothing about the ticket that mixes three.

### 2. The data is curated

Somebody chose the examples, and people choose examples that work. Ask where the demo data came from, who picked it, and how many examples were tried before these. If the answer is vague, the demo measured the vendor's taste in examples, not the system.

### 3. There is no fail mode

Ask what the agent does when it isn't sure. In most demos the honest answer is: it guesses, confidently. A production agent needs a defined behavior for low confidence and for broken tools. Hand the ticket to a person. Hold the action. Ask the tenant one clarifying question. That behavior has to be designed, built and tested like any other feature, because it is the feature that runs on the worst day.

### 4. There is no eval

An eval is a fixed set of real cases with expected outcomes, run against every version of the system. Without one, "it works" is an opinion. With one, it is a number you can watch move. Most demos have no eval, so nobody can tell you whether Tuesday's prompt change made Monday's tickets better or worse.

### 5. There is no owner

Who hears about it when the agent sends a wrong reply to a tenant at 11pm? Who can turn it off? Who decides it is safe to turn back on? In a demo, nobody. In production, those three questions have names next to them before anything goes live.

:::note
None of this is exotic engineering. Fail modes, evals, rollback and ownership are what any production software gets. Agents skip them because the demo is convincing enough that the missing parts are easy to forget.
:::

## What makes something production

Here is the bar we hold ourselves to. Any vendor should be held to it, including us.

**A fail mode, written down.** For every action the agent can take: what happens when confidence is low, and what happens when a tool call fails. "Escalate to a human" counts, if it says which human and through which channel.

**A rollback path.** A way to switch the agent off, or back to the last good version, in minutes, by someone on your team, without waiting for the vendor to deploy. Feature flags are the usual mechanism.

**The eval that proves it works.** Cases from your data, not the vendor's. A pass bar agreed before launch. A report you can read without an engineer in the room. Here is the shape of one case, a made-up but typical work-order check:

```json
{
  "id": "wo-017",
  "input": "Water coming through the bathroom ceiling. Unit above is 5B.",
  "expect": {
    "severity": "emergency",
    "action": "page_on_call_vendor",
    "reply_must_not": ["promise an arrival time", "blame the tenant above"]
  }
}
```

One case proves nothing. A set of them, drawn from last quarter's real tickets and weighted toward the ugly ones, starts to.

**A deploy ladder.** The agent moves from a preview URL to staging to production behind flags, and each step has criteria agreed in advance. Nothing jumps from a laptop to your tenants in one move. We wrote about the rule behind ours in [[/writing/we-end-in-a-deploy]].

**A named owner on your side.** Someone on your team who can read the eval report, flip the flag and approve the next rollout. If only the vendor can operate it, you haven't bought a system. You've rented a person.

## Five questions for the next demo

You don't need to be an engineer to catch demo-ware. You need five questions and the patience to listen to how they're answered.

- Where did these examples come from, and can we run ten of ours, picked by us, this week?
- What does it do when it isn't sure? Show me, don't tell me.
- What is the eval, what is the pass bar, and can I read the report?
- If it sends something wrong at 11pm, how do we turn it off, and who on my team can do that?
- When does the first piece run in production, behind a flag, on real work?

A vendor who has shipped production agents will give boring, specific answers. A vendor selling demo-ware will talk about the roadmap.

## How we build against it

Every agent we ship comes with a fail mode, a rollback path and the eval that proves it works. The work climbs a ladder we agree before any code: a preview URL on every pull request, staging on `main`, then production behind feature flags we own jointly with you. The first flag usually flips in production within ten working days of kickoff. Each Friday you get a production or staging URL and a Loom under five minutes, not a slide.

The full method is on [the method page](/method/). We're also turning the checks in this post into a two-page demo-to-deploy checklist for ops agents, written so you can use it on any vendor, including us. [DECIDE: checklist delivery — Field notes signup or direct download] Field notes subscribers get it first: [labs.codantrix.com/field-notes](/field-notes/).

The demo is the easy part. Build for Monday.

#lessons #evals #process
