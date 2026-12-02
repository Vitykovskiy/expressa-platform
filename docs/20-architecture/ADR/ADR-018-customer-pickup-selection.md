---
title: "ADR-018: customer pickup selection"
type: adr
owner: root
status: proposed
date: 2026-11-14
last_verified: 2026-11-29
knowledge_role: decision
scope: system
sources:
  - ADR-012-back-office-source-contract.md
  - ../../00-meta/Update-protocol.md
  - ../../../backend/src/orders/adapters/postgres-order-unit-of-work.ts
---

# ADR-018: customer pickup selection

## Context and authority

The customer can choose a pickup window. This supersedes the customer-selection exclusion in ADR-012 and MVP scope. The service uses the Moscow business day (`Europe/Moscow`) for operating hours, pickup and new daily order numbers. Configured capacity, ten-minute windows, occupancy and atomic allocation remain required.

This is the pre-code contract decision A01-S1. `proposed` means implementation and independent review are pending; it is not a runtime or user acceptance claim. The bounded additive implementation may proceed under the original request. No framework, storage topology or existing public API is removed.

## Customer API target

Add `GET /api/v3/orders/pickup-slots`, under the same customer authentication/authorization as order creation. Register the static route before `:orderId`. Return 200 with `serviceDay` (`YYYY-MM-DD` in Moscow), `timeZone: "Europe/Moscow"`, `slotMinutes: 10`, `acceptsNewOrders: boolean` and `slots: [{startsAt, endsAt, available}]`. Timestamps use canonical UTC ISO serialization. Back-office `/api/v3/backoffice/settings` returns the same `timeZone` and interprets each pair of `weeklyHours` as Moscow wall-clock times, Monday through Sunday. The Moscow service date selects the daily interval. Read settings, database clock and occupancy in one consistent read snapshot. Send `Cache-Control: no-store`. The response exposes availability without reserving capacity or publishing order identities or counts.

Generate the day's ten-minute candidates in ascending order. The first starts at the later of opening and the next ten-minute boundary at or after the database clock. Subsequent starts are ten minutes apart. Windows end at or before closing. Availability is active occupancy below configured capacity. Include occupied candidates as unavailable and return an empty list after the day's candidates end. `acceptsNewOrders=false` prevents booking independently of capacity. The business day changes at midnight in Moscow. New order numbers use the day of the assigned window.

Extend `POST /api/v3/orders` with optional `pickupSlotStart: string`. Omission means automatic nearest selection. Explicit `null`, malformed or noncanonical UTC timestamp is 400 `VALIDATION_ERROR`. Accept only the start; server derives the end. Both successful paths retain existing response shape, including assigned `pickupSlot`, monetary/item snapshots and status.

For explicit selection, after idempotency replay and existing catalog/total/intake revalidation, acquire the same singleton settings row lock as automatic allocation. Read fresh database time and occupancy after acquiring that lock. Require the start to be a member of the freshly generated candidate sequence and its active count below capacity. Past, different-day, settings-invalidated and occupied candidates return 409 `PICKUP_SLOT_UNAVAILABLE`, with normal error envelope and `details: null`. Never substitute another window. Automatic exhaustion retains 409 `ORDER_CAPACITY_UNAVAILABLE`. Syntax validation precedes replay; temporal/capacity validation follows replay.

## Atomicity and idempotency

Keep the customer/key advisory lock, replay lookup, fingerprint comparison, settings lock, allocation and all order/snapshot/idempotency writes in the existing unit-of-work transaction. A valid replay returns the original order before capacity revalidation, even after the selected time passes. Failure rolls back all writes; no hold/reservation table exists.

Preserve the exact legacy fingerprint serialization when selection is omitted. For explicit selection append canonical `pickupSlotStart` to the fingerprint. Different explicit choices, or automatic versus explicit, therefore conflict under the same key. Canonicalize validated input once at the transport/domain boundary. Repeat-order continues to omit selection and auto-allocate; do not inherit the source order's time.

## Customer state and recovery

The cart proceeds to a protected `/checkout/pickup` page after existing authentication/registration checks; cart action does not submit. Empty cart returns to cart. The slot page owns final `Оформить заказ`, busy `Оформляем…`. Choosing any row never sends POST. The in-memory selection is separate from the immutable submission attempt.

Normal initial successful load with open intake and at least one available candidate selects `Как можно скорее`; explicit rows are mutually exclusive and occupied rows disabled. Loading, read failure, empty capacity and closed intake cannot become a bookable default. On read failure offer the accepted refresh action. A later successful read can establish normal readiness only when not recovering a conflict.

On `PICKUP_SLOT_UNAVAILABLE`, clear selection, retain cart, reload candidates and show transient overlay feedback. Keep the rejected row unavailable if still a current candidate. Submit remains disabled until an explicit choice of an available row or `Как можно скорее`; successful refresh must not silently select. Automatic capacity refusal likewise reloads without silently booking a fallback. Server remains authoritative at final submission.

Network-unknown retry retains the exact body/key and choice of the immutable attempt. Disable preference changes while submission is busy or unresolved retry could create a second order. Retry replays the same attempt without requiring fresh capacity success; otherwise a committed order could become unrecoverable. Definite rejection releases the attempt; corrected selection/body uses a fresh key. Preserve existing changed-total reconfirmation, item correction and closed-intake behavior; never bypass them through the new page. Success clears cart/selection and navigates to the existing order detail. Back navigation does not submit or mutate an order.

Use the accepted one-column layout, CTA-only footer, list-owned scrolling and overlay notification. Show the day and interval in Moscow time without a timezone label. An open picker uses the available HTTP Date header plus elapsed time to exclude expired windows and refresh open intake on the new business day. The server revalidates every new submission against its own clock. A valid unknown-result retry retains its original selection and request, including after the interval passes.

## Compatibility and publication

Reuse existing paired pickup timestamps and ten-minute schema constraint. The database default for new order dates uses the Moscow business day. Previously stored identifiers and pickup timestamps retain their values. Existing clients omitting selection and repeats remain automatic. Publish backend OpenAPI and synchronize both client snapshots. Deploy the backend and the two consumers together because the timezone enum changes. Development databases follow the existing reset policy.

## Consequences and revision trigger

The list is advisory; races remain normal and produce recoverable conflict. The existing settings lock preserves capacity but also preserves existing serialization cost. Independent review must cover actual transaction ordering, legacy fingerprint bytes, both consumers' snapshots, unresolved-network recovery and final responsive rendering. Automated tests and new verification automation remain prohibited by root AGENTS. Reconsider for an explicit future-day/timezone/hold/branch requirement or a verified conflicting primary contract. Infrastructure recovery follows separate inventory and does not alter this contract.
