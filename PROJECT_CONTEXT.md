# Event Software — Project Context

**Last Updated:** December 15, 2026 (through `T-044`)
**Document Purpose:** Living source of truth for product decisions, project scope, technical direction, open questions, and learning goals.

## Start Here Next Time

**Current milestone — Approved December 14, 2026:** The organizer (admin) page, in five phases; see "Approved admin page plan" below. Phases 1 (organizer accounts, `T-040`), 2 (create a meet and build its schedule, `T-041`) and 3 (run the meet: live, delayed, done, `T-042`) are implemented, which completes the MVP. Phase 4 (spreadsheet import and copying a meet, `T-043`) is implemented on top of a shared import draft format, and Phase 5 (reading a photo or PDF of a paper schedule with Claude, `T-044`) produces that same draft for the same preview.

**Next action:** Add a free Gemini API key on the laptop (`docs/ai-schedule-reader.md`) and run the schedule reader eval on the sample schedules; before using real heat sheets, switch to a paid key (Claude by default); add real schedules to `backend/BeThere.Eval/schedules/`. Then run a real meet end to end on the laptop. Every admin phase must also work in the Vercel PR previews against demo data.

**Deferred:** Results, helper accounts, invite and password-reset email, change history, organizer branding, and PostgreSQL.

**Last completed — December 5 to 9, 2026:**

- `T-031` to `T-034`: Docs brought current, BeThere browser tab icon, in-app live event alerts, and hosting on the home laptop for private testing.
- `T-035`: Share everyone you follow in one link, with "Follow all" for the person who opens it.
- `T-036`: A Vercel preview link for every pull request, running on built-in demo data (`docs/preview-deployments.md`).
- `T-037`: Web push alerts on phones.
- `T-038`: Sport-specific heat and lane details (`Meet.Sport`, `Details` JSON on Event and Registration, templates in `SportTemplates.cs`).
- `T-039`: Athlete search, Morning / Afternoon / Evening schedule filters, and phone layout fixes.
- `T-040`: Organizer accounts (ASP.NET Core Identity, invite-only), every change endpoint limited to the meet's organizers, `/admin` sign-in and My meets, and "Back to organizer view" in the meet menu for signed-in organizers.
- `T-041`: Create a meet and build its schedule at `/admin`: Schedule, People, Entries (lanes and order) and Details tabs, drafts that only organizers see until published, and editable demo meets in the previews.

**Earlier — completed December 4, 2026:**

- `T-024`: Automated tests. xUnit API tests (`backend/BeThere.Tests/`, in-memory SQLite from the migrations) and Vitest + React Testing Library spectator-flow tests against a fake API.
- `T-025`: Viewer polish pass. Event times use the meet's time zone, the banner shows a formatted date, and smaller visual and behavior fixes from the UI review.
- `T-026`: The shared time-first `ScheduleCard` is used everywhere events are listed, including the dashboard; individual schedules no longer repeat the person's own chip.
- `T-027`: A fresh clone runs. Development startup applies migrations before seeding, and local database files and `bin/`/`obj/` output are no longer tracked.
- `T-028`: Individual schedules replace the full meet banner with a back-link breadcrumb (meet name, date, venue) and a centered athlete hero tinted in the participant's avatar color.
- `T-029`: Every screen inside a meet has its own address (`/meet/CODE`, `/meet/CODE/my-schedule`, `/meet/CODE/schedule`, `/meet/CODE/people/ID`), so browser Back, Forward, and reload keep the spectator's place. Share links are unchanged.
- `T-030`: On phones the meet banner collapses to the meet name, one "date · venue" line, and a meet-code chip (about 86px tall instead of about 340px). Desktop is unchanged.

**Current implementation:** React + JavaScript + Vite + plain CSS frontend; ASP.NET Core/.NET 10 + EF Core backend; SQLite local persistence. `frontend/src/api/meetApi.js` retrieves a meet by code plus its events, participants, and registrations. `frontend/src/App.jsx` stores the joined code under `event-software.active-meet`, stores followed participant IDs under a meet-specific localStorage key, restores the meet through the API, and loads shared URLs such as `/meet/FALL?participants=3,4`. The current screen comes from the address bar through a small hand-written router (`frontend/src/utils/routes.js` and `frontend/src/hooks/useRoute.js`). The viewer supports participant search/following, personalized and individual schedules, read-only share links, stable initials avatars, a responsive dashboard, shared navigation, a colored global header, a meet-information banner (compact on phones), a breadcrumb and athlete hero on individual schedules, and a hamburger side panel. The backend has Meet, Event, Participant, and Registration models, migrations, Meet/Event/Participant/Registration endpoints, server-side meet-code generation, and Development seed data. Automated tests cover the API and the main spectator flows. Organizers sign in at `/admin` (`T-040`); every change to a meet requires one of its organizers. Organizers create and set up meets there (`T-041`); new meets are drafts until published. Meet-day screens, photo avatars, cross-meet person identity, and imported schedules are not yet implemented.

### Approved admin page plan

**Status: Approved December 14, 2026; Phases 1 and 2 implemented (`T-040`, `T-041`).** Full plan: [BeThere admin page plan](https://claude.ai/artifact/ScnMgoBTxBvThNv8RLMx6F).

Goal: give organizers one place to create a meet, build or import its schedule, and run it on meet day (mark events live, delayed, or done), so spectator alerts fire from real data instead of only from the clock. Spectators stay anonymous; only organizers sign in.

- **Organizer sign-in:** accounts with ASP.NET Core Identity and a sign-in cookie, invite-only at first (no public sign-up, no email). Accounts are created on the server with `dotnet BeThere.dll --add-organizer EMAIL` (password typed at a hidden prompt); the Development seeder adds a demo organizer who owns the seeded meets. Chosen over a secret admin link per meet and Sign in with Google. It holds up as the product grows: email confirmation and reset, two-step sign-in, Google or Microsoft login buttons, PostgreSQL and multiple servers are all added on top of the same accounts. Only enterprise SSO might later move sign-in to a hosted service, and the authorization checks would stay the same.
- **Authorization:** a new `MeetOrganizer` table (`UserId`, `MeetId`, `Role`: `owner` now, `helper` later). Every POST/PUT/DELETE under `/bt/meet/{meetId}/...` requires an organizer of that meet. Read endpoints by meet code stay public; `GET /bt/meet` becomes "my meets". Push subscribe/unsubscribe stays anonymous.
- **Data model:** `Event` gains `Status` (`scheduled`, `live`, `done`, `cancelled`), `DelayMinutes`, and `StatusUpdatedAt`; the planned `StartTime` is kept and the expected start is `StartTime + DelayMinutes`. `Meet` gains `IsPublished` (true for existing meets, false for new ones). Registrations get a `PUT` that changes only `Details` (lane, order). All migrations only add columns or tables with safe defaults.
- **Alerts:** an organizer-set status wins; otherwise the clock decides using the expected start. Marking an event live pushes right away, and a new "running N min late" alert is deduped per delay amount. `PushAlertRules.cs` and `utils/eventAlerts.js` change together, with tests on both sides. The open app re-fetches events every 30 seconds and when the tab comes back into view.
- **Screens** (inside the existing React app and hand-written router): `/admin` (sign in, My meets), `/admin/new` (create meet), `/admin/meet/CODE` (Details, Schedule, People, Entries, Publish switch), and `/admin/meet/CODE/live` (one-handed meet-day controls: Live, +5 min, +15 min, Done, push all later events back). Forms build themselves from the meet's `detailFields`.
- **Previews:** every admin phase works in the Vercel PR previews against demo data, signing in as the demo organizer (`demo@bethere.test` / `bethere-demo`), so admin work is reviewed the same way as spectator work.

Phases:

1. **Organizer accounts and locked writes.** Identity, `MeetOrganizer`, the write policy, "my meets", the first account and demo organizer, and a plain `/admin` sign-in. Tests: signed out gets 401, another organizer gets 403, owner succeeds.
2. **Create a meet and build its schedule.** Create meet, the Set up tabs, the registration details `PUT`, and the Publish switch.
3. **Run the meet: live, delayed, done.** Event status and delay, the shared alert rule change, immediate push on Live, the delayed alert, the meet-day screen, and the 30-second refresh. **End of the MVP.**
4. **CSV paste.** Paste a schedule and entry list from a spreadsheet, with a preview table to fix mistakes before saving; copy an existing meet as a template.
5. **AI agent that builds a meet from paper.** The organizer photographs a printed schedule or heat sheet, or uploads a PDF. The server sends it to Claude's vision API with the sport template and asks for the meet, events, people and entries in a fixed JSON shape. The result opens as a draft in Phase 4's review table with unclear values flagged, and nothing is saved until the organizer confirms. The API key stays on the server, the agent never invents people, times or dates the paper does not show, and previews use a saved sample result instead of calling the API.

Later, separately approved: results and "finished" alerts, helper accounts that can only change statuses, invite and password-reset emails, change history, organizer branding, and PostgreSQL when hosting moves off the laptop.

### Share everyone you follow

**Status: Implemented December 8, 2026 (`T-035`)**

- My People has a "Share all" button when two or more people are listed. It shares one link with all of them, in the existing form `/meet/CODE?participants=11,12,13`.
- Opening a share link shows a "Shared with you" banner naming the people, with "Follow all N" and "Show my people". The shared people are shown for the visit only and never overwrite the viewer's own follow list; Follow/Unfollow buttons always change the viewer's own list.
- "Follow all" adds the shared people to the viewer's list and removes `?participants=` from the address. "Show my people" removes it without saving.
- This replaces the earlier rule against a dashboard-wide share button: the user asked for it on December 8, 2026. It lives in the My People heading, next to the people it shares.

### Approved navigation and phone banner

**Status: Implemented December 4, 2026 (`T-029`, `T-030`)**

- Each screen inside a meet has its own address: `/meet/CODE` (Dashboard), `/meet/CODE/my-schedule`, `/meet/CODE/schedule` (Full Schedule), and `/meet/CODE/people/ID` (one participant).
- Moving between screens adds a browser history entry. Joining and leaving a meet replace the current entry, so Back from the dashboard leaves the app and Back after leaving cannot reopen the meet.
- Reload reopens the same screen and person. The screen a participant was opened from is saved with the history entry, so the breadcrumb's Back keeps its label after a reload; opened directly, it goes to the Dashboard.
- Share links keep their form (`/meet/CODE?participants=3,4`). A fresh share link opens My Schedule; during a shared visit `?participants=` stays in the address across screens.
- Unknown pages, participants who are not in the meet, and addresses from another meet are replaced with the correct address. An unknown meet code shows the join screen with a message.
- Routing is hand-written (about 100 lines) instead of using React Router, because there are only five addresses and the code is meant to be readable while learning. Switching to React Router later only touches those two files and `App.jsx`.
- On phones the meet banner shows the meet name, one "date · venue" line, and a meet-code chip. Desktop keeps the full banner.

### Approved individual schedule redesign

**Status: Implemented December 4, 2026; header revised by `T-028`**

- ~~Keep the meet-information banner above the individual schedule.~~ Replaced in `T-028`: individual schedules show a compact back-link breadcrumb (meet name, date, venue) instead of the full meet banner, and the profile card is a centered athlete hero tinted in the participant's avatar color.
- Add a large current initials/color avatar, leaving room for a future participant photo.
- Show the participant's name and team on the participant profile card.
- Do not show the meet name on the participant profile card; the breadcrumb already provides that context.
- Add a three-dot menu to the profile card.
- The menu contains `Share schedule` and a state-aware `Follow` or `Unfollow` action.
- Reuse the Option A time-first event cards from Full Schedule for the participant's events.
- Keep future actions such as sending a good-luck message out of the menu until they are implemented.

### Approved pre-meet entry and participant actions

**Status: Implemented December 4, 2026**

- Use a welcoming join screen before a meet is loaded rather than a bare form.
- Keep the meet-code form as the primary action and explain that no account is required.
- Show a short three-step guide: enter a code, choose people, and see a focused schedule.
- Remove the dashboard-wide `Share My Schedule` button.
- Give each person a three-dot menu wherever an individual can be managed.
- Each menu includes `Share schedule` and either `Follow` or `Unfollow` based on the current followed state.
- Reuse the same menu component on My People rows and individual participant schedules.
- Keep the participant picker’s direct Follow/Following controls because it is the discovery surface.
- Keep future actions, such as good-luck messages, out of the menu until they are implemented.

### Approved web push alerts

**Status: Implemented December 8, 2026 (T-037)**

- Followed people's "starting soon" (10 minutes before) and "live now" alerts reach phones even when BeThere is closed, through standard web push. iPhone needs the home-screen app (iOS 16.4+); Android Chrome works directly.
- No accounts: each browser's push subscription is stored per meet with its followed participant IDs, and updated when follows change.
- The API runs the scheduler and records each sent alert, so each phone gets each alert once. Timing and wording match the in-app rules.
- VAPID keys live in configuration (`~/bethere/data/push.env` on the laptop), never in git. Without keys the app keeps open-app alerts only.
- Next: a live test meet on the laptop, then organizer-driven live status.

### Approved live event alerts (in-app first)

**Status: Implemented December 7, 2026 (T-033)**

- Notifications are now in scope, starting with in-app alerts. Full web push is the planned next step, followed later by organizer-driven live status.
- A followed participant's event is "starting soon" within 10 minutes of its start and "live" from start to end (15 minutes when no end time is set).
- Schedule cards show Live now / Starts in N min badges, and an alert strip above the meet banner lists followed people's current events.
- "Turn on alerts" on the dashboard asks for browser notification permission and then sends one notification per event and status while BeThere is open. The setting is stored per meet in localStorage.
- A service worker and web app manifest are in place so web push and iPhone home-screen installs can build on this work.
- Email and SMS are not planned because they would require contact details and conflict with "no account required".

### Spectator backlog and sequencing

**Status: Decided December 8, 2026, except where marked Proposed**

Before designing the admin (organizer) and participant sides, the spectator side has this backlog, brainstormed December 8, 2026:

1. **Share your whole follow list.** One link opens every athlete you follow, and the person who opens it can follow all of them in one tap. **Implemented December 8, 2026 (`T-035`).**
2. **Accounts or sync.** Keep follows across phones and let a family share one list. **Deferred** (see below).
3. **Live delays.** Show "running 15 min behind" and shift alert times to match. **Deferred until the admin page exists.**
4. **Results.** Show times and places when an event finishes, with an optional alert. **Deferred until the admin page exists.**
5. **Heat and lane details.** Tell people exactly where to look, such as "Heat 3, Lane 5." **Design proposed** (see below).
6. **Add to calendar.** Export followed events to Apple or Google Calendar.
7. **Alert settings.** Choose how early alerts come, or mute a meet.
8. **Venue info.** Map, parking, and session start times.
9. **Offline mode.** Keep the schedule cached for gyms and pools with bad signal.
10. **Search and filters.** Find athletes by team and filter the day by session. **Implemented December 9, 2026 (`T-039`).** Sessions are Morning, Afternoon and Evening from each event's start time on the meet's clock (user's choice, December 9, 2026); a stored per-event session can come with the admin page.

Web push (building on `T-033`'s service worker) is also **in progress**.

**Delays and results wait for the admin page.** Someone has to say an event is running behind or enter a result, so both are built after an admin page exists that can record them and notify spectators.

**Accounts (updated December 14, 2026).** Organizer accounts use ASP.NET Core Identity (`T-040`). Accounts will be required for admins when the admin side is built. Spectators stay anonymous, with follows saved on the device; the shared follow-list link covers moving follows between devices. An optional spectator sign-in (for example, a magic link by email) for people who want sync is worth considering later, not now. Reasons: parents at a meet need the schedule in seconds, not a sign-up form; login, password resets, email, and security are real work; and storing personal data brings privacy obligations.

#### Sport-specific event details (heat, lane, and others)

**Status: Approved December 8, 2026; implementation next**

Goal: show details such as Heat and Lane for sports that use them, without empty or meaningless fields for sports like dance.

- Each meet has a sport, and each sport has a template listing the detail fields that apply: swimming and track get Heat and Lane; gymnastics gets Rotation or Apparatus; dance gets Studio, Category, and Order.
- Events (and, where the value belongs to one athlete, registrations) store those details as optional fields. One data model serves every sport, and a new sport is just a new template.
- The UI shows only fields that have values, so a dance schedule never shows an empty "Lane."
- The admin page later uses the same template to decide which fields to ask for.
- Details that belong to the whole event (such as heat or rotation) go on the event; details that belong to one athlete in it (such as lane or performance order) go on the registration.

**Storage — Approved December 8, 2026:** no new tables; one migration.

- `Meet` gets a `Sport` column (for example `track`, `swim`, `dance`).
- `Event` gets an optional `Details` JSON text column, such as `{"heat": 3}` or `{"rotation": "Vault"}`.
- `Registration` gets an optional `Details` JSON text column, such as `{"lane": 5}` or `{"order": 12}`.
- Sport templates live in code, not the database: each lists the fields a sport uses, their labels, and whether they belong to the event or the registration. Adding a sport means editing that list.
- The API validates `Details` against the meet's sport template when data is saved, because the database cannot check JSON contents.

Alternatives considered: a typed column per field (simple queries, but a migration for every new sport and mostly empty columns) and new template/detail tables (most flexible, but extra joins and admin screens that only pay off once organizers can define their own sports). Move to tables if that need arrives.

**Working agreement:** Propose a manageable change, let the user approve or modify it, then implement, explain, and verify it. Ask before major architectural changes. Keep this status and the roadmap current as milestones are completed.

## Approved Next Viewer UX Plan

**Status: Implemented December 2, 2026**

The next viewer milestone is a UX refinement pass based on the dashboard layout. It does not require new backend endpoints.

### My People behavior

- My People displays only participants the spectator is currently following.
- When no one is followed, My People shows an empty state and a way to find participants.
- When people are followed, My People includes an Add People action.
- Clicking a followed participant opens that participant's individual schedule.
- Unfollowing a participant is available directly from My People.

### Expandable participant picker

- Find People / Add People opens an expandable panel on the dashboard.
- The panel lists all participants in the meet, not only followed participants.
- Each participant shows whether they are currently followed.
- The spectator can follow or unfollow people without leaving the dashboard.
- Closing the panel preserves the current follow selections.
- Participant search may be added within this panel if the list becomes large.

### Dashboard schedule behavior

- The personalized Upcoming Schedule remains based on followed participants and registrations.
- When no one is followed, the schedule shows a Find People action that opens the participant picker.
- Followed participant names or cards provide a direct path to individual schedules.

### Shared viewer layout

The dashboard's visual structure becomes the shared shell for the viewer screens:

- Consistent meet header with code, date, and location.
- Consistent top navigation for My Schedule and Full Schedule.
- Consistent page width, spacing, cards, buttons, and empty states.
- Clear active-view indication.
- Top navigation is the primary navigation for Full Schedule, My Schedule, and individual participant schedules; redundant bottom back buttons are intentionally omitted.
- Desktop keeps My People on the left and the schedule on the right; mobile stacks the sections while preserving the primary navigation.

### Implementation sequence

1. Change My People to render followed participants only. **Completed in Phase A.**
2. Add the expandable participant picker and Find People / Add People actions. **Completed.**
3. Make dashboard participant cards open individual schedules. **Completed.**
4. Apply the shared dashboard shell to Full Schedule, My Schedule, and individual participant schedules. **Completed.**
5. Verify empty states, follow/unfollow behavior, navigation, and desktop/mobile layouts. **Build and lint completed; browser visual review remains a manual follow-up.**

## Approved Visual Direction

**Status: Decided; current implementation priority.**

- Product name: **BeThere**.
- Desktop: My People on the left and a combined chronological schedule of followed participants on the right.
- Mobile: compact colored header with a hamburger side panel containing Dashboard, My Schedule, Full Schedule, and Leave Meet.
- Navy/coral base styling, an event banner, and customizable organizer branding.
- Consistent participant avatar colors from a coordinated soft palette, with visible names.
- Individual participant schedules and individual/group share-link UI.
- Shared views should resolve participant IDs against current schedule data. Real updates across devices require shared persisted data and are not provided by the current mock prototype.

## Status Labels

This document uses the following labels to prevent ideas from being mistaken for requirements:

- **Decided** — part of the current direction or MVP unless deliberately changed.
- **Proposed** — a likely approach that still needs design, validation, or implementation decisions.
- **Future / Stretch** — intentionally outside the core MVP and should not be added silently.

## 1. Project Overview

**Status: Decided**

Event Software is a web application intended to make large, complicated events easier to navigate. It begins with the spectator experience: helping a parent, sibling, friend, or other attendee quickly answer:

- When is the person I care about participating?
- Where do I need to be?
- What is happening now?
- What is coming up for the people I am following?

The idea grew from the difficulty of navigating events where a large master schedule contains far more information than any one spectator needs. A track meet is the initial concrete use case, but the underlying problem also appears at 4-H competitions, ballroom competitions, and similar multi-participant, multi-activity events.

The first version should turn an event's full schedule into a small, useful personal schedule for each spectator.

## 2. Core Product Vision

### Near-term vision — Decided

Make it easy for a spectator to know **where and when the people they care about are competing**.

The product should provide one source of event information while allowing each spectator to focus on selected participants. The initial experience is spectator-first because that is a valuable, testable problem small enough for the CSE 199 project.

### Long-term vision — Future / Stretch

The same event data could eventually support three related experiences:

1. **Spectators** follow participants and receive a relevant view of the schedule and event activity.
2. **Athletes or participants** receive guidance about when to prepare, warm up, or report.
3. **Organizers** manage participants, schedules, locations, delays, and live updates.

The concept may ultimately be generic enough to support multiple event types rather than being exclusively a track-meet application. That generality is a direction to preserve, not a requirement to fully solve in the MVP.

## 3. Spectator-First MVP

### MVP requirements — Decided

The minimum viable product should allow a spectator to:

1. Enter a short event or meet code.
2. Load the matching event.
3. View the event's full schedule.
4. Browse and select one or more participants to follow.
5. View a personalized schedule containing only activities involving those participants.
6. See the relevant time and location for each scheduled activity.
7. Move clearly between event lookup, the full schedule, participant selection, and the personalized schedule.

The intended basic flow is:

```text
Enter event code
        |
        v
Load event page
        |
        +----> View full schedule
        |
        v
Select participants
        |
        v
View personalized schedule
```

### MVP boundaries — Decided

- Focus current work on the viewer/spectator experience. Image/PDF import, AI extraction, organizer tools, and athlete mode are deferred.
- Use sample or seeded event data if needed to demonstrate the complete flow.
- The first schedule version supports individual participant activities only.
- Relays, heats, flights, lanes, results, live updates, and complex competition rounds are outside the initial MVP.
- The data model should leave room for these features later without requiring them now.
- Preserve working behavior and understandable structure while applying the approved viewer design first, followed by clickable individual participant schedules.
- Produce a real full-stack prototype, not only a visual mockup.
- Do not allow future features to expand the MVP without an explicit scope decision.

## 4. Example User Story

**Status: Decided as the representative use case**

A parent arrives at a track meet to watch two athletes. The meet has many running and field events spread across several times and locations. The parent opens the web app and enters the meet's short code. The app loads the meet page and its complete schedule.

The parent selects both athletes from the participant list. The app then creates a personalized schedule containing only the events involving either athlete. Each entry shows when the event is scheduled and where it will happen. The parent can return to the full schedule when broader context is useful, but does not need to repeatedly search the entire meet schedule to find the events that matter to them.

## 5. Current Technical Direction

### Chosen direction — Decided

- **Application type:** Web app first, rather than a native mobile app.
- **Frontend:** React.
- **Language:** JavaScript.
- **Data/backend platform:** Use the existing ASP.NET Core/.NET API as the backend. SQLite is the database for local development and the laptop server, and stays for now (December 14, 2026). PostgreSQL is the planned move when hosting leaves the laptop, when more than one server runs, or if "database is locked" errors appear. The React frontend communicates with the database only through the .NET API.
- **System shape:** Frontend connected to data through an appropriate backend/API boundary.
- **Version control:** Git and GitHub.
- **Development priority:** Apply the approved viewer design, then add clickable participant schedules using mock data. Preserve the existing join/navigation flow.

### Why this direction was chosen

- A web app keeps the first version accessible and makes an MVP faster to build and test.
- React extends the developer's existing HTML, CSS, and JavaScript learning into modern component-based frontend development.
- The .NET API provides a clear backend boundary and creates a meaningful full-stack learning opportunity; the persistence provider will be selected separately.
- Working across the frontend, API/data boundary, and database creates meaningful full-stack learning and portfolio experience.
- Git and GitHub build professional version-control habits and preserve the project's history.

### Important implementation detail — Meet, Event, Participant, and Registration connected

The frontend now uses the .NET API for meet lookup and loads persisted events, participants, and registrations for the active meet. Participant following and personalized schedules are implemented as session-only React behavior. If AI importing is resumed later, use the backend for server-side AI access and storage with user approval. AI credentials must stay on the server. Architecture should evolve from demonstrated needs and the 24–36 hour limit; avoid adding layers solely because a larger production system might eventually need them.

**Development launcher robustness — Proposed / Future:** If it remains relevant, make `scripts/start-dev.sh` resolve the repository root from the script's own location so it can be launched from outside the repository root. This is a development-tooling improvement, not part of the current viewer milestone.

**README alignment — Future:** Update the repository `README.md` to accurately describe the current BeThere project, development setup, architecture direction, and available commands. This is documentation follow-up work, not part of the current viewer milestone.

## 6. Preliminary Architecture

**Status: Proposed; Meet, Event, Participant, and Registration implemented**

The current conceptual architecture is:

```text
React Web Frontend
        |
        v
ASP.NET Core/.NET API
        |
        v
SQLite locally; PostgreSQL likely for hosted production
        |
        +-- Events / Meets
        +-- Participants
        +-- Teams / Groups
        +-- Scheduled Activities
        +-- Locations
        +-- Participant-to-Activity Relationships
```

The .NET API is the chosen backend boundary. Authentication, authorization, security rules, deployment, and privileged organizer operations remain future design considerations.

## 7. Initial Data Model

**Status: Decided for the initial implementation**

The first implementation will use a small normalized data model that supports the spectator experience while remaining expandable.

### Meet — Implemented

A meet is the overall scheduled event.

Current fields:

- `id`
- `meet_code`
- `name`
- `location`
- `start_date`
- `end_date`
- `time_zone_id`

The backend also stores a unique four-character `meet_code`, generated by the server. The public lookup endpoint is `GET /bt/meet/code/{meetCode}`; the primary-key lookup remains `GET /bt/meet/{meetId}`.

### Event — Implemented in backend; frontend connection next

An event is one scheduled competition or activity belonging to a meet. The current frontend mock calls these `activities`; the backend uses `Event` to match the domain language being used in the design work.

Initial fields and decisions:

- `id` — primary key.
- `meet_id` — required foreign key to `Meet`.
- `name` — required display name with a reasonable maximum length.
- `start_time` — required `DateTimeOffset` value.
- `end_time` — optional `DateTimeOffset` value.
- `location` — required text value with a reasonable maximum length.

An event name is not unique within a meet because future schedules may contain repeated names for heats or divisions. When `end_time` is present, it must be after `start_time`.

### Participant — Implemented in backend; frontend connection next

A participant is an individual athlete competing in the meet.

Likely fields:

- `id`
- `meet_id`
- `name`
- `team`

The backend provides meet-scoped Participant CRUD routes. `team` is optional, participant names are not unique, and authorization is intentionally deferred during development.

### Registration — Implemented in backend; frontend connection next

A registration will eventually connect a meet-scoped participant to an event. The first registration version supports individuals only. A participant may register for multiple events, an event may have multiple participants, and the combination of participant and event must be unique.

The backend provides meet-scoped registration list, create, retrieve, and delete routes. Registration updates are represented by deleting the old relationship and creating a new one. The database enforces uniqueness on `(participant_id, event_id)`.

This relationship supports the core use case:

- One participant may participate in multiple activities.
- One activity may include multiple participants.
- A spectator may follow multiple participants.
- The application can filter activities through participant entries.

The initial event implementation should use one start time and one text location per event. Relay teams, heats, flights, lanes, results, and live status information are future extensions. Heats, lanes, and other sport-specific details have an approved design: optional `Details` JSON on Event and Registration, chosen by a per-sport template, plus `Meet.Sport` (see "Sport-specific event details" under Start Here Next Time).

### Spectator selections / following

**Status: Proposed / Open**

Until API integration exists, followed-participant selections should live only in React state for the current session. Do not add browser-storage persistence for followed participants. Accounts and server-backed following are not currently part of the viewer milestone.

## 8. Organizer Schedule Input

### Image/PDF import — Deferred idea

Previously approved as the next milestone, then explicitly deferred on October 21, 2026 to restore viewer-first focus. Preserve the idea for later; the following describes a possible future approach, not an active checklist.

An organizer could select one schedule image or PDF, review an editable draft, correct missing or ambiguous information, and confirm the import to open the meet in BeThere.

If resumed and approved, build this in two stages:

1. **UI prototype:** File selection and an editable review table using a clearly labeled sample extraction result. Confirmation loads the reviewed data into the existing meet/schedule views for the current session. Do not imply the sample was extracted from the selected file. A refresh need not preserve this temporary imported meet; make the limitation visible.
2. **Real extraction and storage:** Review the existing .NET backend and agree on an AI provider, supported file limits, validation, code generation, and persistence. Perform extraction through the backend with server-held credentials. Store a confirmed meet so its code resolves to its saved data after refresh. Saving only a code is insufficient until that lookup exists.

The normalized output must match the current frontend shape: `{ meet, participants, activities, entries }`, including `startTime`, `participantId`, and `activityId` in JavaScript. Drafts may contain missing values, but confirmation must validate the required fields and references before loading the existing schedule screens.

Extract meet details, activity names, times, and locations; include participants and their entries only when supplied by the source. Do not invent missing people, enrollment relationships, dates, or times. Let the organizer review the source alongside the draft and correct uncertain values. Resolve the event date and time zone before generating complete activity timestamps. A schedule-only source may produce an empty participant list and must still support viewing activities.

### Later import options — Proposed / Future

- All import work is deferred. Webpage URL import could follow image/PDF import if that work is resumed.
- CSV/spreadsheet import remains a possible structured alternative; it is not the next milestone.
- Full organizer management, automatic publication, natural-language schedule updates, and delay recalculation remain future work.

## 9. Development Seed Data

**Status: Implemented for the development prototype**

`frontend/src/data/meetData.js` remains as historical mock data, but the current frontend uses the .NET API for meet identity, events, participants, and registrations. Persisted registrations now display participants under their events.

The Development-only backend seeder creates five generated meets with ten events, four participants, and registrations each, plus the realistic exploratory meet `FALL` (`Front Range Fall Classic`) with ten events, four participants, and twelve registrations. It is repeatable and preserves existing records.

The remaining JavaScript mock data is retained for reference; the active viewer uses API data.

## Discussed but Not Yet Implemented

These ideas were discussed in the conversation but are intentionally outside the completed viewer slice:

- Recognizing the same person across separate meets. This was identified as a future idea and deliberately deprioritized.
- Sharing links, group sharing, organizer branding, and themes.
- Webpage schedule import is not planned. (Image/PDF import with Claude is implemented in `T-044`.)
- Results and athlete mode. (Meet-day status, delays and their alerts are implemented in `T-042`.)
- Hosted production persistence. SQLite remains local development storage; PostgreSQL is the likely future hosted provider.
- Hosting the frontend for launch. PR previews already run on Vercel with demo data (T-036, `docs/preview-deployments.md`); whatever launch host is chosen must serve `index.html` for unknown paths so addresses such as `/meet/FALL/schedule` load on reload.
- Manual browser visual review of the complete responsive and keyboard-accessible viewer flow.

### Approved next sharing/avatar decision

- Share links will be working read-only URLs such as `/meet/D1A1?participants=3,4`.
- Opening a share link will load the meet through the existing API and select the participant IDs in the URL for the current session.
- Share links do not add accounts, authentication, server-side saved selections, or cross-device editing.
- Mock avatars will use stable initials and deterministic colors in the frontend for now.
- A future photo field can replace the mock avatar presentation, while cross-meet person recognition will require a separate global person identity model; meet-scoped participant IDs are not sufficient for that feature.

## 10. CSE 199 Scope and Constraints

**Status: Decided**

This is a CSE 199 discovery project with approximately **24–36 hours of development time**. The scope must remain deliberately small.

Success means completing a coherent learning-focused prototype with the full spectator flow. It does not mean building a production-ready platform for every kind of event.

Scope principles:

- Spectator experience first.
- Current sequence: approved viewer appearance first, then clickable individual schedules; preserve existing functionality throughout.
- Learning is part of the outcome, not a delay to the outcome.
- Avoid premature abstraction and overengineering.
- Prefer a thin, complete vertical slice over many partially built features.
- Keep stretch features outside the MVP unless the core experience is already working.

## 11. Development Roadmap

**Priority approved December 2, 2026:** Complete and review the spectator viewer against persisted Meet, Event, Participant, and Registration data before selecting the next feature. Propose each manageable implementation change for user approval.

### Completed foundation

- [x] Define the mock meet, participant, activity, and entry structure.
- [x] Join mock meet `5555`, show details and the chronological full schedule, return, and leave.
- [x] Remember only the joined meet code and resolve it against current mock data on refresh.
- [x] Check empty/invalid codes, navigation, refresh, and leaving; build and lint passed October 16.
- [x] Connect meet lookup and the full schedule to the ASP.NET Core API; Development data supplies five seeded meets with ten events each.
- [x] Add Participant and Registration backend slices, including Development seed data and database constraints.
- [x] Add the responsive dashboard, participant following/picker/search, personalized schedule, individual participant schedules, shared navigation, meet banner, hamburger menu, and Full Schedule card redesign.

### Active viewer checklist

- [x] **1. Responsive visual frame:** BeThere header, event banner, navy/coral styling, desktop navigation, and mobile menu navigation.
- [x] **2. Dashboard appearance:** My People on the left, combined upcoming events on the right, persisted participants, and reusable schedule cards.
- [x] **3. Clickable participant names:** Open the selected person's schedule with name, team, activity times, locations, and an empty state. Derive the schedule from existing registrations.
- [x] **4. Search and following:** Add participant search and follow/unfollow; update the combined schedule based on selected participant IDs.
- [x] **5a. Sharing:** Individual and group share links (`/meet/{code}?participants=...`) and Share schedule actions in participant menus. Shared links are read-only views of persisted data.
- [ ] **5b. Themes:** Add organizer branding customization after the core viewer screens. Organizer management remains deferred.
- [x] **5c. Viewer polish (`T-025` to `T-030`):** Meet time zones, consistent schedule cards, breadcrumb and athlete hero on individual schedules, Back/Forward/reload through addresses, and a compact phone banner.
- [x] **5d. Automated tests (`T-024`):** API tests and spectator-flow tests; run them with every change.
- [ ] **6. Viewer review:** Verify mobile layout, keyboard access, empty states, and the complete join / dashboard / participant schedule / full schedule / leave flow; run build and lint for relevant code changes.

### Admin page roadmap — approved December 14, 2026

See [BeThere admin page plan](https://claude.ai/artifact/ScnMgoBTxBvThNv8RLMx6F) and "Approved admin page plan" under Start Here Next Time. Each phase is one or two PRs with its own task record, tests, and a Vercel preview that works on demo data.

- [x] **Phase 1. Organizer accounts and locked writes** (`T-040`).
- [x] **Phase 2. Create a meet and build its schedule** (`T-041`).
- [x] **Phase 3. Run the meet: live, delayed, done** (`T-042`). End of the MVP.
- [x] **Phase 4. CSV paste** and copy a meet as a template (`T-043`).
- [x] **Phase 5. Build a meet from a photo or PDF of a paper schedule** with Claude (`T-044`).

### Deferred work

- Results and "finished" alerts (after the admin page; someone has to enter them).
- Helper accounts, invite and password-reset email, change history, and organizer branding.
- PostgreSQL. SQLite stays for now (decided December 14, 2026); switch when hosting moves off the laptop, when more than one server runs the API, or if "database is locked" errors appear. Until then, back up `bethere.db` regularly (`docs/self-hosting.md`).
- Reusable teams (backlog, not scheduled): see "Reusable teams" in section 13.
- Organizer pre-event messages (backlog, not scheduled): see "Organizer pre-event messages" in section 13.
- An athlete side of the app (backlog, not needed now): see "Athlete / participant mode" in section 13.
- AI interpretation of free-text updates.
- AI delay-recovery assistant (backlog, not scheduled): see "AI delay-recovery assistant" in section 13.

## 12. Learning and Portfolio Goals

**Status: Decided**

The project is intended both to solve a real problem and to help the developer grow beyond a classroom-sized script. Architectural choices should therefore balance delivery speed with opportunities to learn.

Primary learning goals:

- Build a component-based frontend with React.
- Strengthen JavaScript skills in a real application.
- Understand how a frontend retrieves, transforms, and presents backend data.
- Design and query a relational database.
- Learn API and backend boundaries, including how the .NET API connects the frontend to persistent data.
- Practice full-stack architecture and separation of responsibilities.
- Use Git and GitHub throughout development.
- Learn to control scope and make explicit engineering tradeoffs.
- Practice debugging, testing, documentation, and iterative design.

Portfolio goal:

Demonstrate a functioning full-stack prototype and be able to explain the problem, architecture, data model, tradeoffs, limitations, and potential next steps—not merely show finished screens.

## 13. Future Features and Stretch Goals

**Status: Future / Stretch; not part of the spectator MVP**

### Athlete / participant mode

**Status update — December 14, 2026:** the user wants an athlete side of the app eventually; backlog, not needed now. An athlete view would also answer how athletes receive organizer pre-event messages (below).

- A participant-focused view of their own schedule.
- Warm-up guidance based on scheduled start time.
- Recommended report or check-in time.
- Clear directions about where to go next.

Warm-up and report guidance would eventually need rules that account for event type, organizer policy, delays, and the difference between scheduled and actual timing. It should not be presented as reliable guidance until those inputs are trustworthy.

### Organizer pre-event messages — Backlog (December 14, 2026)

**Status: Future idea from the user; not scheduled. Builds on admin Phase 3's alert rules.**

While building a meet, an organizer writes a custom message and picks how many minutes before each participant's event it is sent, for example "Your event starts in 10 minutes. Start warming up." This is the organizer-controlled version of the warm-up guidance above. It would use the expected start (planned start plus delay) so a delayed event moves the message with it, and be deduped like other push alerts.

Open question: today alerts go only to spectators who follow someone, and participants have no way to say "this is me." Participants would need a way to receive the message, such as following themselves or a participant opt-in on their own schedule. The planned athlete side of the app (see "Athlete / participant mode") is the natural home for this. Decide whether spectators following that athlete also see it.

### AI delay-recovery assistant — Backlog (December 14, 2026)

**Status: Future idea from the user; not scheduled. Comes after admin Phase 3 and the paper-to-meet agent (Phase 5).**

When an event runs late, the assistant proposes a reshuffled schedule that resolves conflicts and finishes as close to the original end time as possible.

- **Solver for correctness:** a constraint solver (for example Google OR-Tools) finds a valid order that never double-books an athlete, venue, or lane. An LLM alone cannot guarantee a valid schedule.
- **AI for the human layer:** an LLM turns "the 200m is running 20 late" into a proposal, explains it in plain words ("Move long jump up 15 min; the meet ends 5 min late instead of 20"), and accepts soft rules organizers type in, such as "keep finals after 2 PM."
- **Organizer stays in charge:** the proposal appears on the Meet day screen; nothing changes until the organizer taps Apply, and then the existing delay alerts tell spectators.
- **Prerequisites the app does not track yet:** which events share a venue or lane, minimum rest between an athlete's events, typical event lengths, and which events can run in parallel.

### Organizer mode

**Status update — December 14, 2026:** organizer mode is now the active milestone; see "Approved admin page plan". Original list of ideas:

- Manage existing events and organizer access.
- Manage participants, teams, schedules, and locations beyond the import flow.
- Update delays, locations, and activity status.
- Publish information to spectators and participants.
- Control who may change official event data.

### Live event experience

- Live activity status, including delays and what is currently happening.
- Live scores or results.
- Notifications such as “Your athlete is about to compete.”
- Sport-specific participation signals, such as when a softball player is batting or a basketball player enters the game.
- Real-time changes reflected in relevant spectator and participant views.

### Reusable teams — Backlog (December 14, 2026)

**Status: Future idea from the user; not scheduled**

An organizer can select an existing team or create one, then pull that team's players into a meet instead of entering each athlete by hand. Today a participant belongs to one meet and `team` is a text field, so this needs a team and roster that live outside any single meet. It overlaps with recognizing the same person across meets and would fit alongside admin Phases 4 and 5 as another faster-setup path.

### Remote viewing

The application could become valuable to people who are not physically present by combining schedule context, live status, scores, and participant-specific notifications. Remote viewing is a product direction, not part of the current MVP.

### Cross-event support

Possible event types include track meets, 4-H competitions, ballroom competitions, softball, basketball, and other structured events. Each domain has different scheduling and live-status needs. The MVP should avoid assumptions that make later expansion needlessly difficult, but it should not attempt to model every domain now.

## 14. Open Architecture and Product Questions

**Status: Open; do not treat the items below as settled decisions**

1. Which persistence provider, database schema, and API contract should the .NET backend use? These are not prerequisites for the current viewer milestone.
2. What is the smallest relational schema that cleanly supports the spectator flow?
3. Legacy code may continue using “meet” temporarily, but user-facing product terminology should use “event.”
4. How are short event codes generated, kept unique, validated, and expired?
5. Do spectators need accounts, or should the MVP be anonymous? *(Answered December 8, 2026: spectators stay anonymous with on-device follows; accounts for admins only; optional spectator sign-in may come later.)*
6. How should followed-participant selections be modeled when API-backed persistence is added after the viewer milestone?
7. Are teams/groups required for the first track-meet dataset, or can that relationship wait? *(December 14, 2026: it can wait. Reusable teams that organizers pull players from are on the backlog; see section 13.)*
8. Should locations be their own records or simple fields in the MVP?
9. What authorization rules will protect event data, especially once organizer editing exists? *(Answered December 14, 2026: organizers of a meet, via `MeetOrganizer`, are the only ones who can write to it; reads by meet code stay public.)*
10. How should schedule ordering, simultaneous activities, cancellations, and delays be represented?
11. What real-time mechanism would support future live updates and notifications?
12. How generic should the data model be across event types before domain-specific needs justify specialization?
13. Which parts of the first implementation should be intentionally disposable prototypes, and which should establish lasting conventions?
14. What testing level provides the most learning and confidence within the time limit?

## 15. Decision Log

| Status | Decision | Reason |
|---|---|---|
| Decided | Build a web app first. | It is a practical path to an accessible MVP and avoids native-app complexity. |
| Decided | Use React and JavaScript for the frontend. | This builds on current web knowledge while teaching modern component-based development. |
| Historical decision; superseded November 16, 2026 | Use Supabase for database/backend capabilities. | Original direction; the project now chooses the existing .NET API as its backend. |
| Decided | Use Git and GitHub. | Version control is both a professional practice and a project learning goal. |
| Decided | Target spectators first. | A single audience keeps the MVP coherent and manageable. |
| Decided | Use event-code lookup followed by participant selection and schedule filtering. | This directly solves the central spectator problem. |
| Historical priority; revised October 21, 2026 | Prioritize functionality over appearance. | The current user-approved sequence applies the viewer design first, then clickable participant schedules, while preserving working behavior. |
| Decided | Treat learning and user ownership as core outcomes. | The project is educational as well as functional. |
| Superseded — November 16, 2026 | Use a React → backend/API boundary → Supabase architecture. | Supabase is no longer the active primary backend direction. |
| Decided — November 16, 2026 | Use the existing ASP.NET Core/.NET API as the backend and add real persistence later. | Establishes the backend direction while leaving the persistence provider, schema, and API contract open for a deliberate follow-up decision. |
| Proposed | Model participant/activity enrollment as a many-to-many relationship. | Participants can join multiple activities and activities can contain multiple participants. |
| Future / Deferred | Add athlete, organizer, live-status, scoring, notification, and remote-viewing capabilities. | Viewer-first focus restored October 21; image/PDF import is also deferred. |
| Decided — October 16, 2026 | Use mock data for the current frontend; persist only the joined meet code. | Keep the prototype independent of the API and reload current mock data after refresh. |
| Decided — October 2026; navigation refined December 2, 2026 | Preserve the approved responsive BeThere design. | Two-column desktop dashboard, colored global header, meet-information banner, hamburger navigation on mobile, coordinated avatars, organizer branding, and visual sharing UI. Functional cross-device sharing is not part of the current MVP. |
| Superseded — October 21, 2026 | Prioritize image/PDF import, editable review, and confirmation before styling. | Initially approved to simplify meet entry; later deferred by the viewer-first decision below. |
| Deferred — October 21, 2026 | Choose the AI provider, backend integration, and persistent import storage. | Revisit when import work resumes; inspect existing .NET work and get approval before major architectural changes. |
| Decided — October 21, 2026 (revised) | Apply the approved viewer design first, then make participant names clickable to open individual schedules. | Restore viewer-first focus, keep mock data, and defer AI importing and organizer tools. |
| Decided — November 16, 2026 | Keep followed-participant selections in session-only React state until API integration exists. | Avoid adding browser persistence that will be replaced by the API-backed approach. |
| Decided — November 16, 2026 | Use “event” as the user-facing product term. | Keep the product language general while allowing legacy “meet” code to transition later. |
| Decided — December 4, 2026 | Use a welcoming join screen and per-participant three-dot action menus. | The pre-meet experience should explain the product before asking for a code, while sharing and follow management should stay attached to the person they affect. |
| Decided — December 4, 2026 (`T-028`) | Individual schedules use a back-link breadcrumb and an athlete hero instead of the full meet banner. | The full banner repeated the dashboard and competed with the person; chosen from four mockups (options C and D combined). |
| Decided — December 4, 2026 (`T-029`) | Put each viewer screen in the URL using a small hand-written router instead of React Router. | Back, Forward, and reload should keep the spectator's place. Five addresses do not justify a library, and readable history code supports the learning goal. Revisit if pages multiply. |
| Decided — December 4, 2026 (`T-030`) | Use a compact meet banner on phones; keep the full banner on desktop. | On a phone the full banner took about 40% of the first screen; people and schedules matter more there. |
| Decided — December 8, 2026 | Build the shared whole-follow-list link and web push next on the spectator side. | Sharing a list also covers moving follows between devices; push makes alerts reliable when BeThere is closed. |
| Decided — December 8, 2026 | Defer live delays and results until the admin page exists. | Someone has to record a delay or a result before spectators can be told about it. |
| Decided — December 8, 2026 | Require accounts for admins only; spectators stay anonymous with on-device follows. Optional spectator sign-in may be considered later. | Avoids sign-up friction at meets, auth work, and storing personal data while the shared link handles device moves. |
| Decided — December 8, 2026 | Store sport-specific details as optional fields chosen by a per-sport template in code: `Meet.Sport`, plus a `Details` JSON column on Event (heat, rotation) and Registration (lane, order). Show only fields with values. | One data model and no new tables for every sport; dance never shows an empty Lane; the admin page reuses the template. Typed columns and template tables were considered and rejected for now. |
| Decided — December 16, 2026 (`T-044`) | Add Gemini as a second schedule reader; use Gemini's free tier for testing on sample schedules only, and a paid key (Claude by default) for real heat sheets. | Free for learning and testing, but the free tier lets Google use uploads and its terms ask for no personal information; heat sheets name minors. |
| Decided — December 14, 2026 (`T-044`) | Read paper schedules with Claude (Anthropic C# SDK, `claude-opus-5-5` by default, configurable) behind a swappable `IScheduleReader`; one structured-output request producing the import draft, reviewed in the preview before saving; key in `~/bethere/data/ai.env`; canned answer in previews; an eval harness in `backend/BeThere.Eval`. | One request is simpler, cheaper and easier to test than an agent; reusing the Phase 4 draft and preview keeps a person in charge of what is saved. |
| Decided — December 14, 2026 | Build the admin page next, as Phases 1 to 3 for the MVP, then CSV paste (Phase 4), then an AI agent that builds a meet from a photo or PDF (Phase 5). | Live delays, statuses, and results need someone to enter them; CSV paste comes first so the AI agent can reuse its review step. |
| Decided — December 14, 2026 | Organizer sign-in uses ASP.NET Core Identity accounts with a cookie, invite-only at first, with a `MeetOrganizer` table guarding every write endpoint. | Matches the decision that admins need accounts, is built into .NET, and grows into email, two-step sign-in, social login, and PostgreSQL without a rewrite. A per-meet secret link and Google-only sign-in were rejected. |
| Decided — December 14, 2026 | Admin screens must work in the Vercel PR previews against demo data, signing in as the demo organizer. | Admin work gets reviewed the same way as spectator work. |
| Decided — December 14, 2026 | Keep SQLite for now; move to PostgreSQL when hosting leaves the laptop, when more than one server runs, or if "database is locked" errors appear. Back up `bethere.db` regularly until then. | One laptop and a small number of organizers is well within SQLite's limits; PostgreSQL adds hosting work that is not needed yet. |
| Backlog — December 14, 2026 | Reusable teams: organizers select or create a team and pull its players into a meet. Not scheduled. | Faster meet setup than entering athletes one by one; needs team rosters that live outside a single meet. |
| Backlog — December 14, 2026 | Organizer pre-event messages: a custom message sent a chosen number of minutes before each participant's event. Not scheduled. | Gives organizers warm-up and check-in reminders; builds on Phase 3's alert rules and needs a way for participants to receive alerts. |
| Backlog — December 14, 2026 | Build an athlete side of the app eventually; not needed now. | Athletes need their own schedule, warm-up guidance, and a way to receive organizer pre-event messages. |
| Backlog — December 14, 2026 | AI delay-recovery assistant: a constraint solver plus an LLM proposes a reshuffled schedule after a delay, and the organizer approves it on the Meet day screen. Not scheduled; after Phase 3 and Phase 5. | Recovers delays with valid schedules (solver) that organizers can understand and steer (LLM), without the app changing anything on its own. |

New decisions should be added here with their status and reasoning. If a decision changes, preserve the history and record what replaced it and why.

## 16. Assistant / Mentor Role

**Status: Decided**

ChatGPT's primary purpose in this project is to mentor the user into becoming a better software engineer, not to act as a substitute developer.

The assistant should:

- Propose each manageable change for the user to approve or modify before implementation; explain and verify the result afterward. Ask before major architectural changes.
- Teach the concepts and reasoning behind recommendations.
- Ask or surface questions that encourage architectural thinking.
- Explain tradeoffs, including why one solution fits the current constraints better than another.
- Help the user break problems into understandable, testable pieces.
- Guide debugging by helping form hypotheses, inspect evidence, and understand root causes.
- Review code and decisions with constructive, specific feedback.
- Connect implementation details to broader software-engineering principles.
- Gradually support greater independence and confidence.
- Protect the user's ownership of the project and ability to explain what was built.

The assistant may provide direct implementation or code when the user explicitly asks for it, or when doing so is appropriate to keep the project moving. Even then, it should explain important choices and create opportunities for the user to understand, modify, and defend the work. The default priority is learning, reasoning, and user ownership—not completing every task on the user's behalf.

## 17. Guidance for Future ChatGPT Sessions

Treat this document as the source of truth for the Event Software project until the user updates or overrides it.

Before making recommendations or changes:

1. Read this document in full.
2. Distinguish clearly among **Decided**, **Proposed**, and **Future / Stretch** items.
3. Do not silently promote brainstorming or future features into MVP requirements.
4. Optimize for both a functioning spectator-first prototype and the developer's learning goals.
5. Keep the 24–36 hour CSE 199 constraint visible in architectural and scope decisions.
6. Prefer the simplest design that teaches the relevant concept and supports the current vertical slice.
7. Explain reasoning and tradeoffs; do not merely prescribe tools or code.
8. Preserve user ownership and follow the Assistant / Mentor Role above.
9. Record important new decisions and their reasons in the Decision Log.
10. Update the **Last Updated** date whenever this document changes materially.

When information in this document conflicts with a newer explicit user decision, follow the newer decision and update this document so it remains accurate.

## 18. Current Definition of Success

**Next milestone success:** The viewer review confirms the responsive BeThere design works: navy/coral styling, global header, meet-information banner, two-column desktop dashboard, mobile menu navigation, participant picker, coordinated participant presentation, consistent schedule cards, and keyboard-accessible flows. Selecting a participant opens that person's schedule with name, team, times, and locations. Imports, organizer tools, and authentication remain deferred.

**Overall MVP success:** The project has a successful MVP when a spectator can enter a valid event code, load an event through the .NET API from real persisted sample data, view its complete schedule, select one or more participants for the current session, and see a personalized schedule with the relevant times and locations—and when the developer can explain how and why the system works. Functional cross-device sharing is not required for this MVP.
