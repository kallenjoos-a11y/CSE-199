namespace MeetM.Models;

/// <summary>
/// One browser (usually a phone) that asked for push alerts for one meet.
/// The endpoint and keys come from the browser's PushManager.subscribe(); the
/// followed participant IDs are copied from the spectator's follow list so the
/// server knows whose events to alert about.
/// </summary>
public class PushSubscription
{
    public int Id { get; set; }

    public int MeetId { get; set; }

    /// <summary>The push service address for this browser (Apple, Google or Mozilla).</summary>
    public string Endpoint { get; set; } = string.Empty;

    /// <summary>The browser's public encryption key (base64url).</summary>
    public string P256dh { get; set; } = string.Empty;

    /// <summary>The browser's shared authentication secret (base64url).</summary>
    public string Auth { get; set; } = string.Empty;

    /// <summary>Followed participant IDs as a comma-separated list, for example "3,4".</summary>
    public string FollowedParticipantIds { get; set; } = string.Empty;

    public DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset UpdatedAt { get; set; }

    public Meet Meet { get; set; } = null!;

    public List<SentPushAlert> SentAlerts { get; set; } = new();

    public IReadOnlyList<int> GetFollowedParticipantIds() =>
        FollowedParticipantIds
            .Split(',', StringSplitOptions.RemoveEmptyEntries)
            .Select(value => int.TryParse(value, out int id) ? id : 0)
            .Where(id => id > 0)
            .Distinct()
            .ToList();
}
