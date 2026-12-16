using System.Diagnostics;
using System.Globalization;
using System.Text.Json;
using BeThere.Controllers;
using BeThere.Dtos;
using BeThere.Services.Import.Reader;
using MeetM.Models;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace BeThere.Eval;

/// <summary>
/// Scores the schedule reader against hand-checked answers.
///
///   dotnet run --project backend/BeThere.Eval                 every schedule, default model
///   dotnet run --project backend/BeThere.Eval -- --model claude-sonnet-5-5 --effort medium
///   dotnet run --project backend/BeThere.Eval -- --case winter-showcase-photo
///   dotnet run --project backend/BeThere.Eval -- --provider Gemini            free tier, sample schedules only
///   dotnet run --project backend/BeThere.Eval -- --rescore results/2027-01-05-1030-claude-opus-5-5
///
/// Each run saves the model's drafts and a summary under results/ (not
/// committed), so a run can be scored again for free after the scorer or the
/// expected answers change.
/// </summary>
public static class EvalRunner
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true };

    // Dollars per million tokens (input, output). Check claude.com/pricing before relying on them.
    private static readonly Dictionary<string, (decimal Input, decimal Output)> Prices = new()
    {
        ["claude-opus-5-5"] = (4.00m, 20.00m),
        ["claude-sonnet-5-5"] = (2.00m, 10.00m),
        ["claude-haiku-5-5"] = (0.10m, 0.50m),
        // Paid-tier Gemini prices through December 31, 2026; the free tier costs nothing.
        ["gemini-3.8-flash"] = (0.75m, 3.75m),
        ["gemini-3.5-flash-lite"] = (0.30m, 2.50m),
    };

    public static async Task<int> Main(string[] args)
    {
        string? Arg(string name)
        {
            int at = Array.IndexOf(args, name);
            return at >= 0 && at + 1 < args.Length ? args[at + 1] : null;
        }

        string root = FindEvalFolder();
        string schedules = Path.Combine(root, "schedules");
        var cases = Directory.GetDirectories(schedules)
            .Where(folder => File.Exists(Path.Combine(folder, "expected.json")))
            .Where(folder => Arg("--case") is not { } only || Path.GetFileName(folder) == only)
            .OrderBy(folder => folder)
            .ToList();
        if (cases.Count == 0)
        {
            Console.Error.WriteLine("No test schedules found.");
            return 1;
        }

        string? rescore = Arg("--rescore");
        var options = new ScheduleReaderOptions
        {
            Provider = Arg("--provider") ?? Environment.GetEnvironmentVariable("ScheduleReader__Provider") ?? ScheduleReaderOptions.Claude,
            Model = Arg("--model") ?? Environment.GetEnvironmentVariable("ScheduleReader__Model"),
            Effort = Arg("--effort") ?? Environment.GetEnvironmentVariable("ScheduleReader__Effort") ?? "high",
            ApiKey = Environment.GetEnvironmentVariable("ScheduleReader__ApiKey"),
        };

        if (rescore == null && options.EffectiveApiKey() == null)
        {
            Console.Error.WriteLine(options.IsGemini
                ? "No API key. Set GEMINI_API_KEY (or load ~/bethere/data/ai.env), or use --rescore to score a saved run."
                : "No API key. Set ANTHROPIC_API_KEY (or load ~/bethere/data/ai.env), or use --rescore to score a saved run.");
            return 1;
        }

        IScheduleReader reader = options.IsGemini
            ? new GeminiScheduleReader(Options.Create(options), NullLogger<GeminiScheduleReader>.Instance, new SimpleHttpClientFactory())
            : new ClaudeScheduleReader(Options.Create(options), NullLogger<ClaudeScheduleReader>.Instance);
        string model = options.EffectiveModel;
        string runName = options.IsGemini ? model : $"{model}-{options.Effort}";

        string runFolder = rescore != null
            ? Path.GetFullPath(rescore, root)
            : Path.Combine(root, "results",
                $"{DateTime.Now.ToString("yyyy-MM-dd-HHmm", CultureInfo.InvariantCulture)}-{runName}");
        Directory.CreateDirectory(runFolder);

        var rows = new List<object>();
        long inputTokens = 0, outputTokens = 0;

        Console.WriteLine(rescore != null
            ? $"Scoring the saved run in {runFolder}"
            : $"Reading {cases.Count} schedule(s) with {reader.Name}{(options.IsGemini ? "" : $" at effort {options.Effort}")}. This calls the API{(options.IsGemini ? " (free tier: Google may use what you send)" : ", which costs money")}.");
        Console.WriteLine();
        Console.WriteLine($"{"Schedule",-28} {"Events",7} {"People",7} {"Entries",8} {"Fields",7} {"Overall",8} {"Secs",6}");

        foreach (string folder in cases)
        {
            string name = Path.GetFileName(folder);
            Meet meet = JsonSerializer.Deserialize<Meet>(File.ReadAllText(Path.Combine(folder, "meet.json")), Json)!;
            var expected = JsonSerializer.Deserialize<MeetImportDraft>(File.ReadAllText(Path.Combine(folder, "expected.json")), Json)!;
            string saved = Path.Combine(runFolder, $"{name}.json");

            MeetImportDraft actual;
            double seconds = 0;
            if (rescore != null)
            {
                if (!File.Exists(saved))
                {
                    Console.WriteLine($"{name,-28} (not in this run)");
                    continue;
                }
                actual = JsonSerializer.Deserialize<MeetImportDraft>(File.ReadAllText(saved), Json)!;
            }
            else
            {
                string file = Directory.GetFiles(folder, "schedule.*").Single();
                byte[] bytes = await File.ReadAllBytesAsync(file);
                string mediaType = ScheduleReaderController.Sniff(bytes.AsSpan(0, Math.Min(12, bytes.Length)))
                    ?? throw new InvalidOperationException($"{file} is not a photo or PDF.");

                var clock = Stopwatch.StartNew();
                try
                {
                    ScheduleReadResult result = await reader.ReadAsync(
                        new ScheduleUpload(bytes, mediaType, Path.GetFileName(file)), meet, CancellationToken.None);
                    actual = result.Draft;
                    inputTokens += result.Usage?.InputTokens ?? 0;
                    outputTokens += result.Usage?.OutputTokens ?? 0;
                    foreach (string note in result.Notes) Console.WriteLine($"  note: {note}");
                }
                catch (ScheduleReadException exception)
                {
                    Console.WriteLine($"{name,-28} failed: {exception.Message}");
                    actual = new MeetImportDraft();
                }
                seconds = clock.Elapsed.TotalSeconds;
                await File.WriteAllTextAsync(saved, JsonSerializer.Serialize(actual, Json));
            }

            DraftScorer.Score score = DraftScorer.Compare(expected, actual);
            Console.WriteLine(
                $"{name,-28} {score.Events.F1,7:P0} {score.People.F1,7:P0} {score.Entries.F1,8:P0} {score.FieldAccuracy,7:P0} {score.Overall,8:P0} {seconds,6:0}");
            foreach (string mistake in score.Mistakes) Console.WriteLine($"  - {mistake}");

            rows.Add(new
            {
                schedule = name,
                events = score.Events,
                people = score.People,
                entries = score.Entries,
                score.FieldAccuracy,
                score.Overall,
                score.Mistakes,
                seconds,
            });
        }

        if (rows.Count > 0)
        {
            Console.WriteLine();
            Console.WriteLine($"Mean overall score: {rows.Average(row => (double)row.GetType().GetProperty("Overall")!.GetValue(row)!):P1}");
        }

        if (rescore == null)
        {
            string cost = Prices.TryGetValue(model, out var price)
                ? $"about ${(inputTokens * price.Input + outputTokens * price.Output) / 1_000_000m:0.000}"
                : "unknown for this model";
            Console.WriteLine($"Tokens: {inputTokens:N0} in, {outputTokens:N0} out (thinking included). Cost: {cost}.");
            await File.WriteAllTextAsync(Path.Combine(runFolder, "summary.json"), JsonSerializer.Serialize(new
            {
                options.Provider,
                model,
                options.Effort,
                inputTokens,
                outputTokens,
                schedules = rows,
            }, Json));
            Console.WriteLine($"Saved to {Path.GetRelativePath(Directory.GetCurrentDirectory(), runFolder)}");
        }

        return 0;
    }

    private sealed class SimpleHttpClientFactory : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => new() { Timeout = TimeSpan.FromMinutes(5) };
    }

    /// <summary>The BeThere.Eval folder, whether run with dotnet run or from bin/.</summary>
    private static string FindEvalFolder()
    {
        string? folder = AppContext.BaseDirectory;
        while (folder != null && !File.Exists(Path.Combine(folder, "BeThere.Eval.csproj")))
        {
            folder = Path.GetDirectoryName(folder);
        }
        return folder ?? Directory.GetCurrentDirectory();
    }
}
