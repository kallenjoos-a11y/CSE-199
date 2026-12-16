# Reading paper schedules with AI: setup

The Import tab can turn a photo or PDF of a printed schedule or heat sheet into
an import preview. The server sends the file to an AI model, Claude
(Anthropic) or Gemini (Google), and gets back a draft in the same format a
spreadsheet produces. Nothing is saved
until an organizer checks the preview and presses **Import**.

Without an API key, BeThere works as before and the Import tab says the reader
"isn't set up on this server yet". Vercel preview links never call Claude: they
show a sample schedule for any upload, so reviewers can try the flow for free.

How it is built, and why: [guides/ai-schedule-reader.md](guides/ai-schedule-reader.md).

## Which one to use

| | Gemini free tier | Claude (paid) |
| --- | --- | --- |
| Cost | Free, within daily request limits | Cents per read; prepaid credit |
| What happens to your uploads | Google may use them to improve its products, and people may review them | Not used for training by default |
| Use it for | Testing with **sample** schedules, such as the ones in `backend/BeThere.Eval/schedules/` | Real heat sheets |

Gemini's terms say not to send personal information to the free tier, and
not to use the API in apps likely to be used by people under 18
([terms](https://ai.google.dev/gemini-api/terms_preview),
[pricing](https://aistudio.google.com/docs/pricing)). Real heat sheets list
athletes' names, often minors', so keep them off the free tier. The plan:
Gemini free for testing now, a paid key (Claude, or paid Gemini) before real
meets.

## Gemini: a free key for testing

1. Go to <https://aistudio.google.com> and sign in with your Google account.
   A student Gemini plan usually covers the Gemini app, not the API, but the
   API's free tier works for any account that meets Google's terms.
2. Choose **Get API key**, then **Create API key**. Copy it.
3. On the laptop, open `~/bethere/data/ai.env` (see step 4 below for where it
   comes from) and remove the `#` in front of these two lines, pasting your key:

   ```
   ScheduleReader__Provider=Gemini
   GEMINI_API_KEY=your-key
   ```

4. `sudo systemctl restart bethere`. The log should say
   `Schedule reader is on: Gemini (gemini-3.8-flash).`

To try it without the laptop: `export ScheduleReader__Provider=Gemini
GEMINI_API_KEY=your-key` and run the eval (section 6) with
`--provider Gemini`. Free-tier limits are per day and per minute; when they run
out the Import tab says "The free Gemini quota is used up for now".

The rest of this page sets up Claude.

## 1. Make an Anthropic Console account

The API is billed separately from a Claude.ai subscription (Pro or Max does not
cover it).

1. Go to <https://console.anthropic.com> and sign up (Google sign-in works).
2. Add a payment method and buy a small amount of prepaid credit, for example
   $5 or $10, under **Settings → Billing**. Prepaid credit is itself a hard cap:
   when it runs out, requests fail until you add more.

## 2. Set a monthly spend limit

Under **Settings → Limits** you can set a monthly spend limit for the
organization, and an email alert below it. A limit like $10 a month with an
alert at $5 is plenty for testing; requests stop when the limit is reached and
the Import tab shows "The schedule couldn't be read right now".

Roughly what a read costs with the default model, Claude Opus 5.5 ($4 per
million input tokens, $20 per million output tokens; check
<https://claude.com/pricing>):

| Schedule | Input | Output (with thinking) | Cost |
| --- | --- | --- | --- |
| One phone photo of a page | about 3,000 tokens | 2,000 to 8,000 tokens | about 5 to 17 cents |
| A 5-page PDF heat sheet | about 10,000 tokens | 8,000 to 20,000 tokens | about 20 to 45 cents |

Claude Sonnet 5.5 costs half as much; run the eval (below) before switching to
see whether it reads your schedules as well.

## 3. Create an API key

1. In the Console, open **Settings → API keys** and choose **Create key**.
   Name it after where it will live, such as `bethere-laptop`.
2. Copy the key (it starts with `sk-ant-`). The Console shows it only once.

Treat the key like a password. Never paste it into a chat, a commit, a GitHub
issue or `appsettings.json`. If it leaks, delete it in the Console and make a
new one.

On your own computer you can also sign in without a key, with
`ant auth login` (the Anthropic CLI). The BeThere server runs as a service,
though, so it needs a key.

## 4. Put the key on the laptop (Claude or Gemini)

`install-service.sh` (and `deploy.sh`, the first time it runs after this
change) creates a private file, `~/bethere/data/ai.env`, that the service
loads. Open it:

```bash
nano ~/bethere/data/ai.env
```

Remove the `#` in front of `ANTHROPIC_API_KEY=` and paste your key after the
`=` sign:

```
ANTHROPIC_API_KEY=sk-ant-...
```

(For Gemini, uncomment the two Gemini lines instead; see above.) Save
(Ctrl+O, Enter, Ctrl+X), then restart BeThere and check the log:

```bash
sudo systemctl restart bethere
journalctl -u bethere --since "1 minute ago" | grep "Schedule reader"
```

You should see `Schedule reader is on: Claude (claude-opus-5-5).`

The file is only readable by you (`chmod 600`), sits outside the git clone,
and is kept across updates.

### Changing the model or how hard it thinks

Add either line to `ai.env` and restart:

```
ScheduleReader__Model=claude-sonnet-5-5
ScheduleReader__Effort=medium
```

Effort is the thinking level: `low`, `medium` or `high` (Claude also takes
`xhigh` and `max`). Claude defaults to `high`; Gemini defaults to `low`,
which answers noticeably sooner. More thinking means more tokens and time,
and usually better reading of messy photos. On your development machine:
`dotnet user-secrets set "ScheduleReader:Effort" "medium"`.

When Gemini answers "high demand" (503) or another brief server error, the
reader waits and tries again up to three times (about 20 seconds in all)
before showing "Gemini is very busy right now". The Claude SDK retries
overloaded requests on its own as well. While it works, the Import tab shows
a spinner, a timer and a message that changes the longer it takes.

## 5. Running it on your development machine

On your own computer (`./scripts/start-dev.sh`, or `dotnet run` in VS Code),
there is no `ai.env`. Store the key with .NET user secrets instead: they live
in your user profile, outside the repository, and the app reads them
automatically in Development. From the repository root:

```bash
cd backend/BeThere
dotnet user-secrets set "ScheduleReader:Provider" "Gemini"
dotnet user-secrets set "ScheduleReader:ApiKey" "your-gemini-key"
dotnet user-secrets list      # check
```

(For Claude, skip the Provider line and set your `sk-ant-...` key.) Start the
app; the backend log should say `Schedule reader is on: Gemini (gemini-3.8-flash).`
`dotnet user-secrets remove "ScheduleReader:ApiKey"` takes the key away again.

The eval reads environment variables instead, in the same terminal:

```bash
export GEMINI_API_KEY=your-gemini-key            # PowerShell: $env:GEMINI_API_KEY="your-gemini-key"
dotnet run --project backend/BeThere.Eval -- --provider Gemini
```

## 6. Measuring how well it reads (the eval)

`backend/BeThere.Eval` reads every test schedule in its `schedules/` folder and
scores the drafts against hand-checked answers. It costs a few cents a run:

```bash
set -a; source ~/bethere/data/ai.env; set +a
dotnet run --project backend/BeThere.Eval
```

See [backend/BeThere.Eval/README.md](../backend/BeThere.Eval/README.md) for
adding your own schedules and comparing models.

## Privacy

With Gemini's free tier, uploads may be used by Google and read by reviewers
(see "Which one to use"); use sample schedules only.

With Claude, uploaded files go to Anthropic's API to be read. Anthropic does not train
models on API data by default and keeps API inputs and outputs for a limited
time (see <https://www.anthropic.com/legal/commercial-terms> and the privacy
center). Schedules usually hold athletes' names and teams, which are on the
public heat sheet anyway; don't upload anything more sensitive than that.
BeThere itself does not store the uploaded file: it is read in memory and
dropped once the draft comes back.
