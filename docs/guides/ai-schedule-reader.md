# Study guide: how the paper-schedule reader works

This guide walks through Phase 5, the feature that turns a photo or PDF of a
printed schedule into an import preview. It is written for someone who knows
the BeThere codebase but hasn't used an LLM API before. Read it with the code
open; every section names the files to look at.

Setup (API key, spend limit, the laptop) is in
[../ai-schedule-reader.md](../ai-schedule-reader.md).

## 1. What happens when an organizer uploads a photo

```
Import tab                     .NET API                              Anthropic API
----------                     --------                              -------------
Choose a photo or PDF  ──►  POST /bt/meet/{id}/import/read
                              ScheduleReaderController
                                checks: organizer? file type? size?
                                loads the meet
                              ClaudeScheduleReader.ReadAsync  ──►  Messages API
                                file + instructions + JSON schema    Claude reads it,
                                                                ◄──  answers in JSON
                              DraftCleaner.Clean
                                fixes and flags what it can
Preview (same as CSV)  ◄──  { draft, notes, readBy }
organizer fixes rows
Import                 ──►  POST /bt/meet/{id}/import   (Phase 4, unchanged)
```

The important design choice is in the last two lines: **the AI never saves
anything**. It produces the same *import draft* that a pasted spreadsheet
produces (Phase 4), and the organizer reviews it in the same preview. All the
rules about what a valid meet looks like stay in `MeetImportService`, which
already existed and is already tested.

That is why Phase 4 came first. Once every way of filling a meet produces one
format, adding a new source (an AI, another app's export) is just "produce a
draft".

## 2. Is this an "AI agent"?

Not in the technical sense, and that is deliberate. An *agent* is a loop: the
model decides on an action (call a tool, read a file), your code runs it, the
model sees the result and decides again, many times. That is powerful for
open-ended work but harder to test, slower and more expensive.

Reading a schedule is not open-ended. The input is one file and the output has
a fixed shape. So the feature is **one request and one response**. Start with
the simplest thing that works; reach for an agent only when a single call
can't do the job.

## 3. The files

| File | Job |
| --- | --- |
| `backend/BeThere/Services/Import/Reader/IScheduleReader.cs` | The interface every reader implements, the upload and result records, and `UnavailableScheduleReader` for when no key is set |
| `.../Reader/ClaudeScheduleReader.cs` | The only file that talks to Anthropic: builds the request, streams the answer, turns errors into readable messages |
| `.../Reader/GeminiScheduleReader.cs` | The same job with Google's Gemini API, over plain HTTP (chosen with `ScheduleReader__Provider=Gemini`) |
| `.../Reader/SchedulePrompt.cs` | The instructions (system prompt), the meet facts, and the JSON schema the answer must follow |
| `.../Reader/DraftCleaner.cs` | Checks and tidies the model's answer before anyone sees it |
| `.../Reader/ScheduleReaderOptions.cs` | Settings: model, effort, max tokens, API key, file size |
| `.../Reader/DraftScorer.cs` | Compares a draft with the correct answer (used by the eval) |
| `backend/BeThere/Controllers/ScheduleReaderController.cs` | The two endpoints, plus file-type sniffing |
| `backend/BeThere/Program.cs` | Chooses the Claude reader when a key exists, otherwise the "not set up" one |
| `frontend/src/components/admin/importTab.jsx` | `ReadPaperSchedule` card and `handlePaper` |
| `frontend/src/api/adminApi.js` | `getScheduleReader`, `readSchedule` (a `FormData` upload) |
| `frontend/src/utils/importDraft.js` | `isScheduleFile`, `checkScheduleFile`, `draftFromReader` |
| `frontend/src/utils/shrinkPhoto.js` | Shrinks big photos to 2,000 px JPEG in the browser before upload (and converts HEIC where the browser can) |
| `frontend/src/demo/demoScheduleReader.js` | The canned answer for Vercel previews |
| `backend/BeThere.Eval/` | The eval: test schedules, expected answers, the runner |
| `backend/BeThere.Tests/ScheduleReaderTests.cs`, `DraftScorerTests.cs` | Tests, with a fake reader so they never call Claude |

## 4. LLM API basics, using this feature as the example

### A request is a conversation

Anthropic's Messages API takes a list of *messages* (user, assistant, user...)
and returns the next assistant message. Ours has a single user message. Its
*content* is a list of *blocks*: here, the file and a short text.

```csharp
Messages =
[
    new BetaUserMessageParam
    {
        Content = new List<BetaContentBlockParam>
        {
            file,                                                    // image or PDF block
            new BetaTextBlockParam { Text = SchedulePrompt.MeetContext(meet) },
        },
    },
],
```

The file travels inside the JSON as **base64** text
(`Convert.ToBase64String(upload.Bytes)`). Photos become an *image* block and
PDFs a *document* block; Claude reads both, including handwriting and tables.

### The system prompt

`System = SchedulePrompt.System` is a separate field for standing instructions:
who the model is working for and the rules of the job. It's the same for every
request. Facts that change per request (this meet's name, days, sport) go in
the user message instead. Keeping the system prompt fixed makes runs
comparable in the eval and lets the API cache it.

### The model and effort

`Model = "claude-opus-5-5"` picks the model. `OutputConfig.Effort = "high"`
says how hard it should think before answering. Claude Opus 5.5 always *thinks*
(it reasons privately first); effort controls how much. Thinking is billed as
output tokens, so effort is a cost/quality dial. Both are settings
(`ScheduleReaderOptions`), not code, so you can try Sonnet 5.5 or `medium`
effort without a rebuild.

### Tokens and cost

Models read and write *tokens*, pieces of words of about 3 to 4 characters. A
phone photo costs roughly 1,500 to 3,000 input tokens; a schedule's JSON answer
a few thousand output tokens, plus thinking. You pay per million tokens
(Opus 5.5: $4 in, $20 out), so one read is cents. The reader logs the token
counts of every read, and `ScheduleReadResult.Usage` carries them to the eval,
which prints the cost of a run.

`MaxTokens = 32000` is a ceiling on the answer (thinking included), not a
target. If the model hits it, the answer is cut off mid-JSON; the reader checks
for that (`stop == "max_tokens"`) and asks for fewer pages.

### Streaming

A big schedule can take a minute or more. A request that sits silent that long
can be cut off by a network timeout, so the reader uses
`CreateStreaming`: the answer arrives in small pieces (events) and the code
appends the text pieces as they come. The `message_start` event carries the
input token count; the `message_delta` event at the end carries the *stop
reason* and output token count.

### Stop reasons: why did it stop?

- `end_turn`: finished normally.
- `max_tokens`: ran out of room (see above).
- `refusal`: a safety check declined the request. Very unlikely for a heat
  sheet, but the code must not treat an empty answer as an empty meet.

### Structured outputs: getting JSON you can trust

The naive approach is to ask "please answer in JSON" and hope. Models usually
comply, but "usually" means a parsing bug in production one day. Instead the
request includes a **JSON Schema** (`OutputConfig.Format`), and the API
*constrains* generation so the answer always matches it: right property names,
right types, no extra fields.

`SchedulePrompt.AnswerSchema(meet)` builds that schema. Two details:

- `details` is narrowed to this meet's sport. A dance meet's schema allows only
  `studio`, `category` and `order`, so the model can't invent a `lane`.
- Every property is listed in `required`, with optional ones allowed to be
  `null` (`anyOf: [string, null]`). Structured outputs work best when the shape
  is completely fixed.

The schema guarantees **shape**, not **truth**. The model can still misread a
smudged 10:20 as 10:00. That's what the next two layers are for.

### Refusal fallbacks

The request also sets `Betas = ["server-side-fallback-2026-07-01"]` and
`Fallbacks = new Default()`. If a safety classifier ever declines a request,
the API retries it on a recommended fallback model instead of failing the
upload. It's the recommended default for the newest models and costs nothing
when unused.

## 5. Prompt design

Read `SchedulePrompt.System` top to bottom. The choices behind it:

1. **Say who the output is for and what matters.** "An organizer reviews
   everything you return... accuracy matters more than completeness: leave a
   field empty and add a warning rather than guess." This one sentence shapes
   every judgment call the model makes.
2. **Explain the target format in the domain's words.** "Girls 100m Dash -
   Heat 2" is the event "Girls 100m Dash" with heat 2. Examples like this
   settle ambiguity faster than abstract rules.
3. **Give the model the context a person would have.** The meet's days let it
   map "Saturday" or "Day 2" to a real date; the sport's detail fields tell it
   what "Ln" or "Order" means. A person reading the heat sheet would know these
   things; the model only knows what we send.
4. **Ask for warnings, in the organizer's language.** "Start time is smudged;
   read as 10:30." These show up under the row in the preview, so the organizer
   knows exactly what to check.
5. **Forbid invention explicitly.** "Never invent events, people, times or
   results that are not on the page. Ignore scores, results, advertisements."
6. **No step-by-step reasoning instructions.** The model thinks on its own
   (effort controls how much). Telling it how to think tends to make results
   worse on current models, not better.

When you change the prompt, run the eval before and after (section 8). A prompt
change that "looks better" can still score worse.

## 6. Never trust the model's answer: the cleaner and the preview

`DraftCleaner.Clean` runs on every answer, whatever model produced it:

- Times like `9:00 AM` become `09:00` (`NormalizeTime`).
- Keys are renumbered `e1, e2...` / `p1, p2...` and entries remapped, so
  repeated or odd keys can't break the preview.
- An entry pointing at a person or event that doesn't exist is dropped, and a
  note says so. Duplicate entries are merged.
- An empty location becomes the venue, with a warning. A date outside the meet
  days gets a warning. One-day meets get their date filled in.
- `null` detail values are removed.
- An answer that isn't JSON at all becomes a readable error, not a crash.

Then the organizer sees the draft in the Phase 4 preview, where every problem
is marked in red and **Import** stays disabled until it's fixed. Two layers of
checking: code for what's mechanical, a person for what needs eyes on the
paper.

## 7. Designing for change: the interface

```csharp
public interface IScheduleReader
{
    bool IsAvailable { get; }
    string Name { get; }
    Task<ScheduleReadResult> ReadAsync(ScheduleUpload upload, Meet meet, CancellationToken cancellationToken);
}
```

The controller only knows this interface. `Program.cs` decides which
implementation to use:

```csharp
builder.Services.AddSingleton<IScheduleReader>(services =>
{
    ...
    return ClaudeScheduleReader.ApiKey(options.Value) == null
        ? new UnavailableScheduleReader()
        : ActivatorUtilities.CreateInstance<ClaudeScheduleReader>(services);
});
```

That one seam gives three things:

1. **No key, no crash.** `UnavailableScheduleReader` reports `IsAvailable =
   false`, so the Import tab shows a calm "not set up" message.
2. **Tests that never call Claude.** `BeThereApiFactory` swaps in
   `FakeScheduleReader`, which returns a fixed JSON answer through the real
   `DraftCleaner`. The tests check the endpoint, file checks, cleaning and
   "nothing is saved" for free, in milliseconds.
3. **Another model.** `GeminiScheduleReader` is exactly that: one more class
   implementing the interface, chosen by the `Provider` setting. It reuses
   `SchedulePrompt` (same instructions, same schema) and `DraftCleaner`, so the
   eval compares the two models fairly.

### Claude and Gemini side by side

Reading the two readers next to each other is a good way to see what is the
same in every LLM API and what is just naming:

| Idea | Claude (`ClaudeScheduleReader`) | Gemini (`GeminiScheduleReader`) |
| --- | --- | --- |
| How the code calls it | Anthropic's official C# SDK | Plain `HttpClient` and JSON (`generateContent` REST endpoint) |
| Standing instructions | `System` | `systemInstruction` |
| The file | image or document block, base64 | `inline_data` part, base64 |
| Structured output | `OutputConfig.Format` with a JSON schema | `generationConfig.responseFormat.text.schema` |
| Answer length cap | `MaxTokens` | `maxOutputTokens` |
| Why it stopped | `stop_reason`: `end_turn`, `max_tokens`, `refusal` | `finishReason`: `STOP`, `MAX_TOKENS`, `SAFETY`... |
| Thinking | `OutputConfig.Effort` (default `high` here); billed as output | `thinkingConfig.thinkingLevel` (default `low` here); `thoughtsTokenCount` |
| Busy server | The SDK retries overloaded requests itself | Our own retry loop with growing waits (`RetryDelays`) |
| Key | `x-api-key` (the SDK sends it) | `x-goog-api-key` header |

An SDK saves you from writing request and response classes and handles
retries and streaming; plain HTTP shows you exactly what goes over the wire.
Both end in the same place: text that must match the schema, which then goes
through `DraftCleaner`.

Free is not free of trade-offs: on Gemini's free tier Google may use what you
send to improve its products, so it's for sample schedules only (see the setup
doc).

The frontend has the same seam in demo mode: `demo/demoApi.js` answers the two
reader endpoints with `demoScheduleReader.js`, so Vercel previews show the
whole flow without a key.

### Shrinking photos before they leave the phone

A phone photo is 12 megapixels, far more than a model needs to read print:
Claude and Gemini scale big images down anyway, and you pay for the upload
time. `shrinkPhoto` draws the photo onto a canvas at 2,000 pixels on the long
side and saves it as a JPEG, usually a few hundred KB. Because the browser
does the decoding, Safari also turns iPhone HEIC photos into JPEGs for free.
This idea came from comparing BeThere with a classmate's Gemini project.

### Security details worth noticing

- Both endpoints use the organizer policy, like every other organizer write.
- `ScheduleReaderController.Sniff` checks the file's first bytes (`%PDF`, the
  JPEG and PNG signatures...), not its name or the browser's claimed type, so a
  renamed file can't slip through.
- The key is read from configuration or the `ANTHROPIC_API_KEY` environment
  variable, never from a committed file. On the laptop it lives in
  `~/bethere/data/ai.env`.
- The uploaded file is held in memory for the request only, never written to
  disk or the database.

## 8. The eval: how you know it works

Unit tests prove the code around the model works. They can't tell you whether
the model reads schedules *well*. For that there's an **eval**: a set of
inputs with known correct answers, and a score.

`backend/BeThere.Eval/schedules/` has one folder per schedule:

- `schedule.pdf` or `schedule.png`: what the reader sees;
- `meet.json`: the meet it belongs to;
- `expected.json`: the correct draft, checked by a person.

The two included ones are synthetic, made from `source.html`. One is a clean
two-day PDF heat sheet (tests date mapping and 12-hour times). The other is a
tilted "photo" of a dance run sheet with a crossed-out time and a handwritten
correction, and a routine whose time is only "to follow" (tests that the model
reads the correction and doesn't invent a time).

`DraftScorer.Compare` matches rows the way a person would (events by name and
date, people by name, ignoring case and punctuation) and reports:

- **precision**: of the rows the model returned, how many are real;
- **recall**: of the real rows, how many the model found;
- **F1**: one number that balances both;
- **field accuracy**: on matched rows, how many times, locations, teams and
  details are right;
- a list of mistakes in plain words.

Why not just compare the JSON text? Because the model may number keys
differently or list rows in another order and still be perfectly right.

The workflow for any change to the prompt, model or effort:

1. Run the eval and note the scores and cost.
2. Make one change.
3. Run it again. Keep the change only if scores hold or improve at a cost you
   accept.

`--rescore` scores a saved run again without calling the API, useful when you
fix an expected answer or change the scorer.

## 9. Cost and privacy choices

- **Provider**: Gemini's free tier for testing on sample schedules; a paid
  key (Claude by default) for real heat sheets, which hold minors' names.
- **Model**: Opus 5.5 by default for the best reading of messy photos. A meet
  is set up once, so a few cents per read is small. Sonnet 5.5 halves that;
  the eval tells you whether it's good enough for your schedules.
- **Effort `high`**: reading handwriting and crossed-out times benefits from
  thinking. Try `medium` in the eval.
- **Hard caps**: prepaid credit and a monthly limit in the Console, plus the
  20 MB file limit and 32,000-token answer limit in the code.
- **Only organizers can trigger a read**, so a stranger can't spend your
  credit.
- **Data**: the file goes to Anthropic's API (not used for training by default)
  and is not stored by BeThere. Schedules hold names and teams that are already
  public on the heat sheet.

## 10. Trying changes yourself

- **Without a key:** change `DraftCleaner` or the frontend and run
  `dotnet test BeThere.slnx` and `npm test`. `FakeScheduleReader` and the demo
  reader exercise everything except the model itself.
- **With a key, locally:** `export ANTHROPIC_API_KEY=...`, run
  `./scripts/start-dev.sh`, sign in as the demo organizer and upload a photo on
  the Import tab. The backend log shows the tokens used.
- **Measuring:** `dotnet run --project backend/BeThere.Eval`. Results are saved
  under `backend/BeThere.Eval/results/` (not committed).

## Exercises to try

1. **Read the request.** Set a breakpoint in `ClaudeScheduleReader.ReadAsync`
   (or log `JsonSerializer.Serialize(SchedulePrompt.AnswerSchema(meet))`) and
   look at the schema for a track meet and a dance meet. Which differences come
   from `SportTemplates`?
2. **Add a cleaner rule.** Times like `noon` or `12 noon` currently become an
   empty start with a warning. Make `NormalizeTime` handle them, with a test in
   `DraftCleanerTests`.
3. **Compare models.** Run the eval with `--model claude-sonnet-5-5` and with
   `--effort medium`. Write down scores, seconds and cost for each. Which would
   you pick, and why?
4. **Break the prompt on purpose.** Delete the "Never invent" line from
   `SchedulePrompt.System` and run the `winter-showcase-photo` case a few times.
   Does the "to follow" routine get a made-up time? Put the line back.
5. **Add a real schedule.** Photograph a real heat sheet, write its
   `expected.json` (start from the reader's own output, then fix it by hand) and
   add it to the eval. Real schedules matter more than any synthetic one.
6. **Show the cost.** Return `Usage` from the read endpoint and show
   "about 6 cents" under the reader notes in the preview. Where should the
   price table live so the backend and the eval share it?
7. **Compare providers.** Run the eval with `--provider Gemini` on the two
   sample schedules, then (once you have a Claude key) without it. Which
   mistakes does each make? Does one handle the crossed-out time better?
8. **Sketch a third reader.** Without calling any API, write
   `OfflineScheduleReader : IScheduleReader` that returns a fixed draft, and
   choose it in `Program.cs` with `Provider=Offline`. Follow how
   `GeminiScheduleReader` was added.
