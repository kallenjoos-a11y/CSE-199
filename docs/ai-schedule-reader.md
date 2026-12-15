# Reading paper schedules with Claude: setup

The Import tab can turn a photo or PDF of a printed schedule or heat sheet into
an import preview. The server sends the file to Claude (Anthropic's model) and
gets back a draft in the same format a spreadsheet produces. Nothing is saved
until an organizer checks the preview and presses **Import**.

Without an API key, BeThere works as before and the Import tab says the reader
"isn't set up on this server yet". Vercel preview links never call Claude: they
show a sample schedule for any upload, so reviewers can try the flow for free.

How it is built, and why: [guides/ai-schedule-reader.md](guides/ai-schedule-reader.md).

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

## 4. Put the key on the laptop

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

Save (Ctrl+O, Enter, Ctrl+X), then restart BeThere and check the log:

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

Effort can be `low`, `medium`, `high` (the default here) or `xhigh`. More
effort means more thinking tokens, so more cost and time, and usually better
reading of messy photos.

## 5. Running it on your development machine

`dotnet run` reads the same settings from environment variables:

```bash
export ANTHROPIC_API_KEY=sk-ant-...
./scripts/start-dev.sh
```

To keep the key out of your shell history, put the `export` line in a private
file outside the repository (for example `~/.bethere-ai.env`, `chmod 600`) and
run `source ~/.bethere-ai.env` before starting.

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

Uploaded files go to Anthropic's API to be read. Anthropic does not train
models on API data by default and keeps API inputs and outputs for a limited
time (see <https://www.anthropic.com/legal/commercial-terms> and the privacy
center). Schedules usually hold athletes' names and teams, which are on the
public heat sheet anyway; don't upload anything more sensitive than that.
BeThere itself does not store the uploaded file: it is read in memory and
dropped once the draft comes back.
