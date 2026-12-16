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

    /// <summary>Claude only: how hard the model thinks (low, medium, high, xhigh or max).</summary>
    public string Effort { get; set; } = "high";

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
