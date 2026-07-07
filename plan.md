# We Never Meet — MVP Plan

## Phase 1: Running Prototype

- Create a Vite React TypeScript app.
- Build the dashboard, event list, event detail, payment entry, expense entry, and settlement view.
- Include the legacy sheet concepts as first-class product areas: attendance calendar, monthly dues ledger, member color legend, and event expense ledger.
- Use seed data and browser state only.
- Verify with production build and screenshots.

## Phase 2: Domain Hardening

- Add unit tests for equal-split settlement.
- Add event participant editing.
- Add editable monthly dues input on top of the current yearly subtotal view.
- Add editable attendance calendar by month on top of the current read-only calendar.
- Add integer KRW settlement tests that prove balances sum to zero.
- Add empty, loading, and validation states.
- Keep payments and expenses separated in UI copy and data model.
- Introduce explicit party/cost-block records before relational DB hardening so expense rows, fund balance, transfer notes, and close state are grouped.

## Phase 3: Persistence

- Serve a small API from the same Node server.
- Store group state in a server-local SQLite DB file.
- Replace local-only storage with API-backed shared group state.
- Add token-based member/organizer permissions.
- Later harden JSON document storage into relational tables for groups, members, attendance_marks, events, event_members, monthly_dues, payments, party_cost_blocks, expenses, expense_shares, and audit logs.

## Phase 4: Sharing

- Add read-only event share page.
- Add share token table and expiry controls.
- Add public-safe settlement summary.

## Phase 5: Extensions

- Selected participant split.
- Custom amount split.
- Receipt upload.
- Discord notification hooks.
- Closed-event settlement snapshots.
