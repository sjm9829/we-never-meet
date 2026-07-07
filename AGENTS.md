# AGENTS.md - We Never Meet

This project is the first pilot for the AI organization Design Review role.

## Channel

- Discord channel: `#we-never-meet` (`1511379706648461392`)
- Use this channel for project-specific planning, implementation, review, and
  verification summaries.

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

## AI Role Card

Use `AI_ROLE_CARD.md` for project-specific AI staffing rules.

Default routing:

- OpenClaw: project coordinator, local executor, verifier, and final synthesis
- CodexBot: source structure, implementation risk, patch review, and test risk
- GeminiBot Design Review: UI flow, information architecture, UX copy, mobile
  behavior, accessibility, and visual consistency

## Design Review Trigger

Ask GeminiBot for Design Review when work includes:

- a new screen
- a new user flow
- navigation or routing visible to users
- major layout changes
- UX copy that changes product meaning
- mobile or accessibility-sensitive UI

Skip Design Review for backend-only, test-only, refactor-only, dependency-only,
or documentation-only work unless 정민님 explicitly asks for it.

## Verification

For UI changes, run the relevant tests/build and Playwright screenshot
verification before reporting done. Include both desktop and mobile screenshots
when layout risk is meaningful.

## Deployment Preference

This project is currently used by friends for testing. For small UI fixes and
low-risk bug fixes, proceed through live deployment after local verification
passes unless there is a special risk case such as data migration, destructive
state change, permission/security change, external cost, broad architecture
shift, or an uncertain rollback path.

OpenClaw should synthesize helper replies into:

- accepted
- rejected
- follow-up
- verification

Ask 정민님 only for approval gates, product-direction conflicts, or changes that
would meaningfully increase scope.
