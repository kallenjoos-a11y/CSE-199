namespace BeThere.Services.Import.Reader;

/// <summary>
/// The "ScheduleReader" configuration section. The API key is a secret: set
/// it with an environment variable (on the laptop, in ~/bethere/data/ai.env),
/// never in a committed file.
/// </summary>
public class ScheduleReaderOptions
{
    public const string SectionName = "ScheduleReader";

    public const string Claude = "Claude";
    public const string Gemini = "Gemini";

    /// <summary>Which company's model reads schedules: "Claude" (default) or "Gemini".</summary>
    public string Provider { get; set; } = Claude;

    /// <summary>The model. Empty means the provider's default (see DefaultModel).</summary>
    public string? Model { get; set; }

    /// <summary>
    /// How hard the model thinks before answering. Claude: low, medium, high,
    /// xhigh or max. Gemini: low, medium or high. Empty means the provider's
    /// default (see DefaultEffort). Less thinking is faster and cheaper, and a
    /// little less careful with messy photos.
    /// </summary>
    public string? Effort { get; set; }

    /// <summary>The longest answer allowed, in tokens. A big meet's draft fits well inside this.</summary>
    public int MaxTokens { get; set; } = 32000;

    /// <summary>
    /// The provider's API key. Falls back to ANTHROPIC_API_KEY for Claude and
    /// GEMINI_API_KEY for Gemini.
    /// </summary>
    public string? ApiKey { get; set; }

    /// <summary>The largest file accepted, in bytes.</summary>
    public int MaxFileBytes { get; set; } = 20_000_000;

    public bool IsGemini => string.Equals(Provider, Gemini, StringComparison.OrdinalIgnoreCase);

    public string DefaultModel => IsGemini ? "gemini-3.8-flash" : "claude-opus-5-5";

    /// <summary>Claude reads at "high"; Gemini at "low", for speed on the free tier.</summary>
    public string DefaultEffort => IsGemini ? "low" : "high";

    /// <summary>The thinking level actually used.</summary>
    public string EffectiveEffort => string.IsNullOrWhiteSpace(Effort) ? DefaultEffort : Effort.Trim().ToLowerInvariant();

    /// <summary>The model actually used.</summary>
    public string EffectiveModel => string.IsNullOrWhiteSpace(Model) ? DefaultModel : Model;

    /// <summary>The key actually used, or null when none is set.</summary>
    public string? EffectiveApiKey()
    {
        if (!string.IsNullOrWhiteSpace(ApiKey)) return ApiKey;
        string? fromEnvironment = Environment.GetEnvironmentVariable(IsGemini ? "GEMINI_API_KEY" : "ANTHROPIC_API_KEY");
        return string.IsNullOrWhiteSpace(fromEnvironment) ? null : fromEnvironment;
    }
}
