using BeThere.Services.Import.Reader;
using MeetM.Models;

namespace BeThere.Tests.Infrastructure;

/// <summary>
/// Stands in for Claude: returns a fixed answer (as the model's JSON text),
/// run through the same DraftCleaner the real reader uses.
/// </summary>
public class FakeScheduleReader : IScheduleReader
{
    public string AnswerJson { get; set; } = """{"events":[],"people":[],"entries":[],"notes":[]}""";

    /// <summary>When set, reading fails with this message, like a refusal or an outage.</summary>
    public string? FailWith { get; set; }

    public ScheduleUpload? LastUpload { get; private set; }

    public bool IsAvailable => true;

    public string Name => "Fake reader";

    public Task<ScheduleReadResult> ReadAsync(ScheduleUpload upload, Meet meet, CancellationToken cancellationToken)
    {
        LastUpload = upload;
        if (FailWith != null) throw new ScheduleReadException(FailWith);
        var (draft, notes) = DraftCleaner.Clean(AnswerJson, meet);
        return Task.FromResult(new ScheduleReadResult(draft, notes, Name));
    }
}
