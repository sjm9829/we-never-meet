# AGENTS.md - We Never Meet

## How work arrives

정민님 works on this project through the Workbench app. Workbench approval
rules apply here: push, deploy, service restarts, and irreversible deletes are
never done on your own; request them with an `approval_required:` line and stop.

## Project Context

We Never Meet is a React/Vite/TypeScript MVP for moving a group meeting,
attendance, dues, expense, and settlement spreadsheet workflow into a product
surface.

Current product axes:

- monthly attendance calendar
- monthly/yearly dues ledger
- members and member colors
- meetups
- meetup expenses
- settlement

## Design Checklist

Apply this when work adds a screen, route, or user flow, changes layout or
product-significant UX copy, or carries mobile or accessibility risk:

- The UI uses `meetup` as the core entity, not `party`, except when describing
  a place or memo.
- Spreadsheet concepts become app workflows, not one large sheet-like page.
- Users can tell dues, expenses, and settlement apart.
- Member management is visible enough before persistence/Auth work.
- Month/year and meetup context are obvious on screen.
- On mobile the primary action stays reachable and ledgers do not overflow.
- Copy is Korean-first, concrete, and free of internal implementation terms.

## Verification

For UI changes, run `npm run test`, `npm run lint`, and `npm run build`, plus
Playwright screenshot verification before reporting done. Include desktop and
mobile screenshots when layout risk is meaningful.

## Deployment

This project is used by friends for testing. Even small UI fixes and low-risk
bug fixes go live only after 정민님 approves the deploy in Workbench; finish
local verification first and include its evidence in the approval request.
