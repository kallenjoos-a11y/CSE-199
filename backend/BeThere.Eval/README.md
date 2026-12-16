# Schedule reader eval

Reads every test schedule in `schedules/` with Claude or Gemini, compares each draft with
the answer a person checked by hand, and prints scores. It calls the model's API
(a few cents per schedule with Claude, free on Gemini's free tier), so it is a separate program, not part of
`dotnet test`. The scorer itself (`Services/Import/Reader/DraftScorer.cs`) is
unit tested for free in `BeThere.Tests/DraftScorerTests.cs`.

## Running it

From the repository root, with a key loaded (see `docs/ai-schedule-reader.md`):

```bash
set -a; source ~/bethere/data/ai.env; set +a
dotnet run --project backend/BeThere.Eval                       # every schedule, claude-opus-5-5, effort high
dotnet run --project backend/BeThere.Eval -- --model claude-sonnet-5-5 --effort medium
dotnet run --project backend/BeThere.Eval -- --case winter-showcase-photo
dotnet run --project backend/BeThere.Eval -- --provider Gemini   # free tier, GEMINI_API_KEY
```

Run both providers on the same schedules to compare them. The Gemini free tier
lets Google use what you send, so only run it on sample schedules like the two
synthetic ones here, never real heat sheets.

Each run is saved in `results/DATE-MODEL-EFFORT/` (ignored by git, since real
schedules hold real names): one draft per schedule and `summary.json` with the
scores and tokens. To score a saved run again for free, for example after
fixing an expected answer:

```bash
dotnet run --project backend/BeThere.Eval -- --rescore results/2027-01-05-1030-claude-opus-5-5-high
```

## Reading the scores

```
Schedule                      Events  People  Entries  Fields  Overall   Secs
winter-showcase-photo          100 %    80 %     86 %    96 %     90 %     21
  - Teen Lyrical Duets start: expected "10:20", got "10:00"
  - Missing person: Dev Patel
  - Extra person: Dev Patil
```

- **Events, People, Entries** are F1 scores: they drop both for rows the reader
  missed (recall) and for rows it made up or misread (precision). Rows are
  matched by name (and date for events), ignoring case and punctuation.
- **Fields** is the share of times, locations, teams and details that are right
  on the rows that matched.
- **Overall** is the mean of those four. Compare it between runs, models and
  prompt changes; the mistakes list says what to fix.

Model output varies a little from run to run, so a difference of a few points
on two schedules means little. Real schedules, and more of them, make the
numbers worth trusting.

## Adding a schedule

Make a folder in `schedules/` with:

| File | What |
| --- | --- |
| `schedule.pdf` or `schedule.jpg` / `.png` | The file the reader sees |
| `meet.json` | The meet it belongs to: `name`, `location`, `startDate`, `endDate`, `timeZoneId`, `sport` (`track`, `swim`, `dance`...) |
| `expected.json` | The correct import draft, in the format of `docs/meet-import-draft.schema.json` |

Write `expected.json` by hand from the paper (or run the reader once, then fix
its draft line by line). Write what the reader should produce: an event with no
printed time has `"start": ""`, and an event with no printed location has the
meet's venue, because that is what BeThere fills in.

The two synthetic schedules were made from `source.html` with `node render.cjs`
(Playwright). Real schedules should be the real photo or PDF; only add ones you
are allowed to keep in the repository, or keep them in a folder outside it.
