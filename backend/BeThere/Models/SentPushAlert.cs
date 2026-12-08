namespace MeetM.Models;

/// <summary>
/// Remembers that a push alert was already sent, so each browser gets each
/// event's "starting soon" and "live now" alert at most once.
/// </summary>
public class SentPushAlert
{
    public int Id { get; set; }

    public int PushSubscriptionId { get; set; }

    public int EventId { get; set; }

    /// <summary>"soon" or "live", matching the frontend's alert statuses.</summary>
    public string Status { get; set; } = string.Empty;

    public DateTimeOffset SentAt { get; set; }

    public PushSubscription PushSubscription { get; set; } = null!;

    public Event Event { get; set; } = null!;
}
