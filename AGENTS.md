# BeThere repository handoff

This is the BeThere event-software project. It is an educational full-stack prototype for spectators at track meets and similar events. The user is learning software engineering and prefers understandable, incremental changes with explanations and approval before substantive implementation.

## Read first

1. Read this file.
2. Read [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md), which is the source of truth for product decisions, scope, roadmap, and deferred work.
3. Inspect the relevant source before making claims about behavior. Older chat summaries and stale documentation are not authoritative when they conflict with the code or the latest explicit user decision.

## Repository layout

- `frontend/` — React, JavaScript, Vite, and plain CSS spectator interface.
- `backend/BeThere/` — ASP.NET Core Web API targeting .NET 10.
- `backend/BeThere/Data/` — EF Core `DbContext` and development seed data.
- `backend/BeThere/Models/` — persistence models.
- `backend/BeThere/DTOs/` — API request/response types.
- `backend/BeThere/Controllers/` — API endpoints.
- `backend/BeThere/Migrations/` — EF Core migrations.
- `frontend/src/api/meetApi.js` — frontend API calls; `frontend/src/api/adminApi.js` — organizer sign-in and My meets.
- `frontend/src/components/admin/` — the organizer pages at `/admin` (a separate small app chosen in `main.jsx`).
- `backend/BeThere/Auth/` — organizer accounts, the meet-organizer authorization check, and the `--add-organizer` command.
- `frontend/src/components/` — React screens and reusable UI components.
- `frontend/src/utils/` — browser persistence and share-link helpers.
- `frontend/src/utils/routes.js` and `frontend/src/hooks/useRoute.js` — the hand-written router that maps addresses to screens.
- `tasks/` — concise task records, currently through `T-044`.
- `docs/self-hosting.md` and `scripts/home-server/` — private test hosting on the home laptop via systemd and Tailscale.
- `docs/preview-deployments.md`, `frontend/vercel.json`, and `frontend/src/demo/` — Vercel preview links on every PR, running the frontend on built-in demo data (`npm run build:demo`).

## Current architecture

- Frontend: React + JavaScript + Vite + plain CSS.
- Backend: ASP.NET Core/.NET 10 + Entity Framework Core.
- Development database: SQLite at `backend/BeThere/bethere.db`.
- API boundary: the frontend communicates with the .NET API; it must never connect directly to SQLite or a future PostgreSQL database.
- Future hosting direction: PostgreSQL is the approved likely production provider, but changing providers or deployment configuration requires explicit user approval.
- Organizer accounts (T-040): ASP.NET Core Identity with an HttpOnly cookie (`bethere.organizer`). Every POST/PUT/DELETE on meets, events, participants and registrations requires a signed-in organizer of that meet (`Auth/MeetOrganizerRequirement.cs`, `MeetOrganizers` table). Spectator reads and push subscriptions stay anonymous. No public sign-up: accounts come from `dotnet BeThere.dll --add-organizer EMAIL`, and Development seeds `demo@bethere.test` / `bethere-demo`.
- Meet setup (T-041): new meets are drafts (`Meet.IsPublished`, existing meets published). `HideDraftMeetsFilter` answers 404 to every GET under `/bt/meet/{meetId}` and to code lookups for a draft unless the caller organizes it; push subscriptions need a published meet. `PUT /bt/meet/{id}/published`, `PUT /bt/meet/{id}/registrations/{id}` (details only) and `GET /bt/sports` were added. Admin screens live in `frontend/src/components/admin/`; organizer addresses are `/admin`, `/admin/new` and `/admin/meet/CODE/{schedule|people|entries|details}` (`parseAdminRoute`). Times are typed on the meet's clock and converted in `utils/zonedTime.js`. Previews keep organizer edits for the browser tab (`demo/demoAdmin.js`).
- Meet day (T-042): `Event.Status`, `DelayMinutes`, `StatusUpdatedAt`; `PUT /bt/meet/{id}/events/{id}/status` (optionally shifting later events) runs the push pass for that meet straight away. The admin "Meet day" tab is `/admin/meet/CODE/live`. The spectator app re-reads events every 30 seconds and on returning to the tab. Backend tests can set the API clock with `Factory.Clock.SetNow`.
- Import (T-043): every way of filling a meet produces a meet import draft (`docs/meet-import-draft.schema.json`, `Dtos/MeetImportDraft.cs`): spreadsheet paste and copying another meet in `frontend/src/utils/importDraft.js`, and the Phase 5 schedule reader. `POST /bt/meet/{id}/import` (`MeetImportService`) saves it all or nothing and reuses matching rows. The admin Import tab is `/admin/meet/CODE/import`. Keep the schema, the C# DTO and the demo handler in step.
- Schedule reader (T-044): `backend/BeThere/Services/Import/Reader/` reads a photo or PDF with Claude (Anthropic C# SDK) or Gemini (`GeminiScheduleReader`, REST; `ScheduleReader__Provider=Gemini`, free tier for sample schedules only) behind `IScheduleReader`, using structured output; `ScheduleReaderController` serves `GET /bt/meet/{id}/import/reader` and `POST /bt/meet/{id}/import/read`, which only returns a draft. Without an API key (`ScheduleReader__ApiKey`, `ANTHROPIC_API_KEY` or `GEMINI_API_KEY`; on the laptop `~/bethere/data/ai.env`) `UnavailableScheduleReader` is used. Tests use `FakeScheduleReader` and never call the API; previews use `demo/demoScheduleReader.js`. `backend/BeThere.Eval` scores the reader on test schedules and costs money to run. Setup: `docs/ai-schedule-reader.md`; study guide: `docs/guides/ai-schedule-reader.md`. Never commit an API key or eval `results/`.

## Implemented backend behavior

The API currently supports:

- Meet lookup by short meet code.
- Meet code generation and uniqueness enforcement.
- Meet, Event, Participant, and Registration models.
- Event CRUD and meet-scoped event lookup.
- Participant CRUD for development, with participants editable by admins in the future.
- Registration create/list/get/delete. Registration does not have a PUT route by deliberate design; registrations are created or removed rather than edited in place.
- Same-meet validation for registrations.
- Database uniqueness for one participant/event registration.
- Web push (T-037): push subscriptions per browser and meet (`/bt/push/...`), a background scheduler that sends "starting soon" / "live now" alerts with dedupe, and VAPID keys from configuration (`WebPush` section; `--generate-vapid-keys` prints a pair). Push is off when no keys are configured.
- Development seed data: five generated meets plus the realistic `FALL` meet (`Front Range Fall Classic`), with events, participants, and registrations.

Important backend files include:

- `backend/BeThere/Program.cs`
- `backend/BeThere/Data/BeThereDbContext.cs`
- `backend/BeThere/Data/DevelopmentDataSeeder.cs`
- `backend/BeThere/Models/`
- `backend/BeThere/DTOs/`
- `backend/BeThere/Controllers/`

## Implemented frontend behavior

The frontend currently:

- Loads a meet by code through the API, then loads its events, participants, and registrations.
- Restores the active meet code from `localStorage`.
- Stores followed participant IDs per meet in `localStorage`.
- Gives every screen inside a meet its own address (`/meet/CODE`, `/meet/CODE/my-schedule`, `/meet/CODE/schedule`, `/meet/CODE/people/ID`) so browser Back, Forward, and reload keep the spectator's place. Joining and leaving replace the history entry instead of adding one.
- Supports shareable read-only URLs such as `/meet/FALL?participants=3,4`.
- Gives shared URL participant IDs precedence for that visit without overwriting saved local follow choices.
- Shows a responsive BeThere header, meet-information banner (compact on phones), desktop navigation, and mobile hamburger panel.
- Shows a dashboard with My People and a personalized upcoming schedule.
- Provides an expandable participant picker with search, team chips, and direct Follow/Following controls.
- Filters Full Schedule and My Schedule (T-039) with a search over events, athletes and teams, a team menu, and day and session chips (Morning/Afternoon/Evening from start times on the meet's clock). Logic lives in `frontend/src/utils/scheduleFilters.js`.
- Shows a reusable full schedule with time-first event cards.
- Opens individual participant schedules with a back-link breadcrumb (instead of the full meet banner), an athlete hero tinted in the participant's avatar color, name, team, schedule cards, and a three-dot actions menu.
- Uses deterministic mock initials/color avatars through `frontend/src/components/avatar.jsx`; real photo avatars and cross-meet identity are future work.
- Shares every followed person in one link through "Share all" in My People (T-035). Opening a share link shows a "Shared with you" banner with "Follow all" and "Show my people"; the shared people never overwrite the viewer's own follow list.
- Uses reusable participant three-dot menus on My People rows and individual schedules. Each menu contains Share schedule and state-aware Follow/Unfollow actions.
- Shows in-app live event alerts (T-033): Live now / Starts in N min badges, an alert strip for followed people, and opt-in browser notifications through `public/sw.js`. With web push (T-037) the server sends those alerts even when the app is closed (`utils/webPush.js`, `hooks/usePushAlerts.js`); without server keys the open app shows them itself. Timing rules live in `frontend/src/utils/eventAlerts.js` and are mirrored in `backend/BeThere/Services/Push/PushAlertRules.cs`. Since T-042 the organizer's event status (live, done, cancelled) wins over the clock, delays move the expected start, and a "running late" alert (`delay:N`) is added; change both files together.
- Uses a welcoming pre-meet join screen with a meet-code form, “No account required” message, and three-step explanation.

Important frontend files include:

- `frontend/src/App.jsx`
- `frontend/src/components/joinMeet.jsx` and `joinMeet.css`
- `frontend/src/components/meet.jsx`
- `frontend/src/components/participantList.jsx`
- `frontend/src/components/participantPicker.jsx`
- `frontend/src/components/participantSchedule.jsx`
- `frontend/src/components/participantActionsMenu.jsx`
- `frontend/src/components/fullSchedule.jsx`
- `frontend/src/components/scheduleCard.jsx`
- `frontend/src/components/shareButton.jsx`
- `frontend/src/utils/followedParticipants.js`
- `frontend/src/utils/shareLinks.js`

## Product decisions to preserve

- The user-facing product term is “event”; legacy code and routes may still use “meet”.
- The current MVP is spectator-first.
- Spectators never sign in. Organizer sign-in exists (approved December 14, 2026); do not add other sign-in flows silently.
- The organizer side follows the phased admin plan in `PROJECT_CONTEXT.md` (Start Here Next Time). Do not add participant identity across separate meets, live updates, results, notifications, or athlete mode without an explicit scope decision.
- Keep the participant picker’s direct Follow/Following controls because it is the discovery surface.
- Keep participant management and single-person sharing in the three-dot menu. Sharing everyone at once is the "Share all" button in the My People heading (approved December 8, 2026), not a separate dashboard-wide button.
- The individual schedule profile card should not repeat the meet name; the breadcrumb already provides that context.
- Keep routing hand-written in `routes.js`/`useRoute.js` unless the user approves adding a router library.
- Future actions such as “send good luck message” should stay out of the menu until implemented.
- The user values learning and ownership. Explain important implementation choices and tradeoffs, but do not overwhelm them with unnecessary architecture.

## Development workflow

For substantive work:

1. Inspect the current code and relevant `PROJECT_CONTEXT.md` sections.
2. Propose a bounded plan covering behavior, files, risks, and verification.
3. Wait for explicit approval unless the user already explicitly requested implementation.
4. Use a concise task record under `tasks/T-NNN.md` for the change.
5. Preserve unrelated user changes in the working tree.
6. Use `apply_patch` for edits.
7. Review the diff and run the appropriate checks.
8. Update `PROJECT_CONTEXT.md` when a product decision or milestone changes.
9. Do not commit, push, deploy, or make destructive changes unless explicitly requested.

The current working tree may contain unrelated uncommitted frontend work, development seed/database changes, generated .NET output, and task records. Do not reset, clean, or discard them. Do not stage local database files, SQLite WAL/SHM files, generated `bin/` or `obj/` output, credentials, or secrets.

## Verification commands

From the repository root:

```bash
dotnet build BeThere.slnx
dotnet test BeThere.slnx
```

From `frontend/`:

```bash
npm run lint
npm run build
npm test
```

`dotnet test` runs the xUnit API tests in `backend/BeThere.Tests/`. They host the real API against a private in-memory SQLite database built from the migrations, so they never touch `bethere.db` and the Development seeder does not run. `npm test` runs Vitest and React Testing Library tests (`*.test.js`/`*.test.jsx` under `frontend/src/`) against a fake API in `src/test/fakeApi.js`, so no backend is needed. Add or update tests when behavior changes. Passing tests do not replace manual browser review. When UI behavior changes, manually review desktop and mobile layouts when practical.

The combined development launcher is:

```bash
./scripts/start-dev.sh
```

Do not install dependencies or launch services unless the approved task requires it.

## Current handoff status

The latest completed tasks are `T-029` (views in the URL so Back, Forward, and reload keep your place), `T-030` (compact meet banner on phones), and `T-031` (documentation brought current). Backend build and tests, frontend lint, build, and tests passed. The next sensible activity is manual desktop/phone review of browser history behavior and the compact banner, followed by the next explicitly approved product milestone.
