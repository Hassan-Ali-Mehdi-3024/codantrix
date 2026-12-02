---
slug: the-deploy-ladder
title: The Deploy Ladder — three rungs, four phases, one flag
tags: process, building, method
excerpt: How an agent climbs from its first pull request to your operations team. The rungs, the phases, what each step has to pass, and what you see every Friday.
status: draft
cover_image_key: (set after upload via /admin/writing editor)
cover_alt: Diagram card of a three-rung ladder labelled preview, staging and production behind flags, with four phase markers along the side
---

In [[/writing/we-end-in-a-deploy]] we wrote down the rule: every change ends in a deploy, or it does not end at all. That post is the why. This one is the how.

On a fixed-scope engagement, an agent has to get from an empty repository to real work orders, tenant tickets or dispatch calls without a big-bang launch. We call the path the Deploy Ladder. It has two parts that people often mix up, so we'll take them one at a time.

- **Phases** describe time: what we are doing this week. Map, Build, Wire, Ship.
- **Rungs** describe place: where the code runs and who can see it. Preview, staging, production behind flags.

Every phase uses every rung. In week one a change already climbs all three. What changes across the phases is how much of the agent is doing real work at the top of the ladder.

## Before the ladder: the scope call

The 30-minute scope call is free, and it scopes the work. There is no paid discovery phase before you sign. If the workflow fits, you get a fixed scope and a fixed price in a SOW, and nothing starts until it is signed.

## The four phases

### Map

The first two days of Map are discovery, and they sit inside the fixed price. We walk the workflow with the people who run it: where tickets come from, who touches them, what "done" means, where things go wrong today. We agree the rungs and who on your side owns the flags before any code is written. [CONFIRM: Map also produces the first draft of the eval set and the list of fail modes]

### Build

We build the spine end to end before we make it smart: intake, the agent loop, logging, the eval harness, the flag. A thin agent that runs through the whole path is worth more in week one than a clever one that runs on a laptop. [CONFIRM: spine-first is the standard Build order]

### Wire

The agent meets your real systems: the property management platform, the CRM, the dispatch board, the inbox. Integrations go through a thin service layer so the agent never writes straight into your database, and every write can be reversed. This is where the eval set grows, because real data is where the ugly cases live.

### Ship

Production behind flags, widened step by step, until the agreed scope is live and the eval passes in production. Then the handoff box, and 30 days of support.

## The three rungs, and what each has to pass

A rung without acceptance criteria is just an environment. These are the checks a change passes before it moves up. [CONFIRM: acceptance criteria per rung match what we run today]

### Rung 1 — internal preview

Every pull request auto-deploys to its own preview URL. Reviewers see it running before they read the diff.

- The build passes and the tests pass.
- The eval suite runs against the preview, and the score is posted on the pull request.
- No eval case that passed on `main` fails here without a written reason.
- A reviewer has clicked through the preview, not just the code.

### Rung 2 — staging on `main`

`main` auto-deploys to a staging URL with realistic fixtures. If `main` is broken, staging is broken, and someone is on it.

- The full eval passes the bar we agreed with you.
- The fail mode is exercised on purpose: a low-confidence case and a failed tool call are forced, and both land where the runbook says they should.
- Rollback is rehearsed: revert the change, and staging returns to the last good behavior.
- Integrations run against a sandbox or in read-only mode, never against live records.

### Rung 3 — production behind flags

Production deploys are continuous. What your tenants, technicians or customers actually see is gated by feature flags we own jointly with you.

- A named person on your side can switch the flag off, and has done it once, on purpose, before it matters.
- Every agent action is logged where your team can read it.
- The flag widens in written steps: shadow mode, then drafts a person approves, then a single queue, then more. Each widening has a condition, usually an eval score on real traffic.
- Nothing widens on a Friday afternoon.

:::note
The flag is the whole trick. It separates deploying code from releasing behavior. We can ship to production every day and still let your team decide, case by case, what the agent is allowed to do.
:::

## First Flip

First Flip is the first feature flag flipped in production. It usually happens within ten working days of kickoff. Usually, not always: it depends on how quickly we get access to the systems involved, and a security review on your side can move it.

The first flip is small on purpose. Often it is the agent running in shadow mode on one queue, or drafting replies that a person approves before anything is sent. [CONFIRM: this describes our real first flips] It is not the finished system. What it proves is the path: access works, deploys work, logging works, rollback works, and your owner knows where the switch is.

That matters more than it sounds. Most of the reasons a project can't reach production (access, security, data quality, a missing owner) are not model problems. First Flip surfaces them in week two, when they are cheap, instead of in week eight, when they are a crisis.

## What you see every Friday

The cadence is async-first, because we are in Lahore and you are most likely in a US or EU time zone.

- **Every working day:** a short written update. What moved, what is blocked, what we need from you.
- **Once a week:** one sync call.
- **Every Friday:** a demo that is a production or staging URL plus a Loom under five minutes.

The Friday URL is the important part. You click it and use the thing. If a Friday demo can't be a URL, something is wrong with the scope, and we would rather tell you that on Friday than find out at the end. [CONFIRM: the Friday Loom always covers what changed, the current eval score and what broke]

## What is in the handoff box

At the end of Ship you get five things, plus the code.

- **Runbook.** How to operate the system: turning agents on and off, reading the logs, what each alert means, what to do when the fail mode fires.
- **Eval report.** The cases, the pass bar, the scores, and the cases that still fail, with what we recommend doing about them.
- **Architecture diagram.** Every component, every integration, and where data flows. Enough for your next engineer, or your next vendor, to pick it up.
- **Loom walkthrough.** A recorded tour of the system and the codebase.
- **30-day support calendar.** Who to contact and when, for the 30 days after handoff.

The code is yours. IP transfers on final payment.

## What it costs, and what it asks of you

Two engagements, both fixed scope and fixed price, no hourly billing. First Agent is $8K — 15K over 4 — 6 weeks: one workflow, one agent or a small team of agents, live in production. Production System is $15K — 30K over 6 — 10 weeks: a multi-agent system with orchestration, evals, observability and a dashboard your team uses. Half at SOW signing, half at production handoff.

From your side the ladder needs three things: access to the systems involved, a person who can answer questions within a working day, and an owner for the flags. Without the third one, the top rung doesn't exist.

The whole method, on one page, is at [the method page](/method/). If you are weighing vendors, read [[/writing/demo-ware]] first. It is the list of what the ladder is built to prevent.

#process #building #method
