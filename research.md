# We Never Meet — Research Notes

## Direction

The previous spreadsheet workflow is treated as historical context only. The new MVP is a standalone web app with a clean product surface first, then a database integration.

## Recommended MVP Stack

- React + Vite + TypeScript for the web UI.
- Mock-first local state for the first working prototype.
- Server-local SQLite for the current shared-state MVP, exposed only through the app server API.
- Keep settlement logic in a pure domain module so it can move from the browser to an API/server layer without rewriting the UI.

## Core Domain

- Members: people who can join events.
- Monthly dues: recurring member/month ledger entries with expected amount, paid amount, status, arrears, and yearly totals.
- Attendance: member/date participation signals with color snapshots so historical calendars do not change when member colors change.
- Events: meetups with date, place, status, memo, and participant list.
- Payments: member dues or deposits tracked for visibility.
- Expenses: actual spending by members, including transfer notes such as "송금(멤버 A)".
- Settlements: equal split for MVP; selected/custom split can be added later.

## Legacy Sheet Patterns Captured

- Monthly attendance calendar: one month grid, date cells, and member color chips.
- Dues ledger: month rows, member columns, yearly subtotal, and arrears row.
- Party cost block: event title/date/place, meeting fund total, expense rows, transfer note, and remaining balance.

## MVP Constraint

Payments and expenses should remain separate concepts. Payment status answers "who paid dues"; settlement answers "who should transfer money to whom" based on actual expenses.

## Post-MVP Data Model

Current persistence stores one JSON document per group in SQLite. Suggested future relational tables:

- groups
- members
- monthly_dues
- attendance_marks
- events
- event_members
- payments
- expense_shares
- expenses
- party_cost_blocks
- settlement_runs
- share_links

The current TypeScript models intentionally map closely to those tables.
