namespace MeetM.Models;

/// <summary>The meet-day states an organizer can put an event in.</summary>
public static class EventStatuses
{
    /// <summary>Nothing set yet: live and starting-soon follow the clock.</summary>
    public const string Scheduled = "scheduled";

    public const string Live = "live";

    public const string Done = "done";

    public const string Cancelled = "cancelled";

    public static readonly IReadOnlyList<string> All =
        [Scheduled, Live, Done, Cancelled];

    /// <summary>The longest delay an organizer can set, in minutes (10 hours).</summary>
    public const int MaxDelayMinutes = 600;
}
