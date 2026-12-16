using BeThere.Dtos;
using MeetM.Models;

namespace BeThere.Services.Import.Reader;

/// <summary>A schedule file an organizer uploaded: a photo or a PDF.</summary>
public record ScheduleUpload(byte[] Bytes, string MediaType, string FileName);

/// <summary>
/// What a reader found: a draft for the import preview (never saved
/// directly), notes about the whole file, which model read it, and the
/// tokens it used (null when no model was called), for cost tracking.
/// </summary>
public record ScheduleReadResult(
    MeetImportDraft Draft,
    List<string> Notes,
    string ReadBy,
    ReadUsage? Usage = null);

/// <summary>Tokens one read used. Input includes the image or PDF pages.</summary>
public record ReadUsage(long InputTokens, long OutputTokens);

/// <summary>
/// Turns a photo or PDF of a paper schedule into a meet import draft.
/// ClaudeScheduleReader and GeminiScheduleReader implement it, chosen by the
/// ScheduleReader:Provider setting; another model is one more class like them.
/// Whatever reads the file, the organizer checks the draft in the preview
/// before anything is saved.
/// </summary>
public interface IScheduleReader
{
    /// <summary>False when the reader is not set up (no API key).</summary>
    bool IsAvailable { get; }

    /// <summary>Short name shown to organizers, such as "Claude (claude-opus-5-5)".</summary>
    string Name { get; }

    Task<ScheduleReadResult> ReadAsync(
        ScheduleUpload upload,
        Meet meet,
        CancellationToken cancellationToken);
}

/// <summary>A failure whose message can be shown to the organizer as is.</summary>
public class ScheduleReadException : Exception
{
    public ScheduleReadException(string message, Exception? inner = null)
        : base(message, inner)
    {
    }
}

/// <summary>Used when no API key is configured: the feature says so instead of failing.</summary>
public class UnavailableScheduleReader : IScheduleReader
{
    public bool IsAvailable => false;

    public string Name => "Not set up";

    public Task<ScheduleReadResult> ReadAsync(
        ScheduleUpload upload,
        Meet meet,
        CancellationToken cancellationToken) =>
        throw new ScheduleReadException(
            "Reading paper schedules is not set up on this server yet. " +
            "See docs/ai-schedule-reader.md to add a Claude or Gemini API key.");
}
