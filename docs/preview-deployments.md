# Preview links for pull requests

Every pull request gets its own clickable BeThere link, hosted free on Vercel, so you can try a change on your laptop or phone before merging.

## How it works

- Vercel watches the GitHub repository. When a pull request is opened or updated, it builds `frontend/` and posts a comment on the PR with a preview link. Each new push updates the link.
- Previews have no .NET backend. The frontend is built with `npm run build:demo`, which sets `VITE_DEMO_MODE=true` (from `frontend/.env.demo`). In that mode `frontend/src/demo/demoApi.js` answers the app's `/bt/...` API calls from built-in demo data instead of the network.
- Demo meet codes:
  - `FALL` — Front Range Fall Classic, the same meet the backend's development seeder creates.
  - `DNCE` — Winter Showcase Dance Competition, the dance meet from the same seeder.
  - `LIVE` — a small meet scheduled around the moment you open it, so "Live now" and "Starts in N min" alerts always have something to show.
- Organizer pages work too: open `/admin` on a preview and sign in with `demo@bethere.test` and `bethere-demo`. The demo organizer runs every demo meet and can create and edit meets. Signing in and any changes last for that browser tab only and reset when it closes.
- Normal builds (`npm run build`, the home laptop, a future real launch) never include the demo code or data.
- Settings live in `frontend/vercel.json`: build command, output folder, and a rewrite that sends every address to `index.html` so links such as `/meet/FALL/schedule` load directly.

What a preview does **not** show: backend changes. A PR that changes the .NET API or the seeder still needs `./scripts/start-dev.sh` or the home laptop to test. If the API's response shape changes, update `frontend/src/demo/demoData.js` in the same PR so previews keep working.

## One-time setup (about 5 minutes)

1. Go to <https://vercel.com/signup> and choose **Continue with GitHub**. Pick the free **Hobby** plan.
2. In the Vercel dashboard choose **Add New… → Project**.
3. Under **Import Git Repository**, find `CSE-199`. If it isn't listed, choose **Adjust GitHub App Permissions** and give Vercel access to that repository.
4. On the configure screen, set **Root Directory** to `frontend` (click **Edit** next to it). Leave everything else as it is; `vercel.json` supplies the build settings.
5. Choose **Deploy**. The first deploy builds `main` and gives you a `…vercel.app` address running the demo.

From then on every pull request gets a Vercel comment with a **Visit Preview** link.

## Good to know

- Vercel may protect preview links so only people signed in to your Vercel account can open them. On a phone, sign in to Vercel in the browser once. To let anyone with the link open previews, turn off **Settings → Deployment Protection → Vercel Authentication** in the project.
- The Hobby plan is for non-commercial use, which fits pre-launch testing. Revisit before launch.
- The production address (built from `main`) is also a demo-data site, not the launch site.
