namespace BeThere.Services.Import.Reader;

/// <summary>
/// The "ScheduleReader" configuration section. The API key is a secret: set
/// it with the ScheduleReader__ApiKey or ANTHROPIC_API_KEY environment
/// variable (on the laptop, in ~/bethere/data/ai.env), never in a committed file.
/// </summary>
public class ScheduleReaderOptions
{
    public const string SectionName = "ScheduleReader";

    /// <summary>The Claude model that reads schedules.</summary>
    public string Model { get; set; } = "claude-opus-5-5";

    /// <summary>How hard the model thinks: low, medium, high, xhigh or max.</summary>
    public string Effort { get; set; } = "high";

    /// <summary>The longest answer allowed, in tokens. A big meet's draft fits well inside this.</summary>
    public int MaxTokens { get; set; } = 32000;

    /// <summary>Anthropic API key. Falls back to the ANTHROPIC_API_KEY environment variable.</summary>
    public string? ApiKey { get; set; }

    /// <summary>The largest file accepted, in bytes (Claude takes up to 32 MB per request).</summary>
    public int MaxFileBytes { get; set; } = 20_000_000;
}
