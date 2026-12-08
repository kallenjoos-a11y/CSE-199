using MeetM.Models;

namespace BeThere.Services.Push;

/// <summary>
/// The same timing rules and wording as frontend/src/utils/eventAlerts.js, so
/// a push alert says exactly what the open app would. Change both together.
/// </summary>
public static class PushAlertRules
{
    /// <summary>How long before an event starts it counts as "starting soon".</summary>
    public const int StartingSoonMinutes = 10;

    /// <summary>Events without an end time count as live for this long after they start.</summary>
    public const int DefaultLiveMinutes = 15;

    public const string Soon = "soon";
    public const string Live = "live";

    /// <summary>Returns "live", "soon" or null for one event at the given moment.</summary>
    public static string? GetEventStatus(Event eventItem, DateTimeOffset now)
    {
        DateTimeOffset start = eventItem.StartTime;
        DateTimeOffset end = eventItem.EndTime ?? start.AddMinutes(DefaultLiveMinutes);

        if (now >= start && now < end) return Live;
        if (now < start && start - now <= TimeSpan.FromMinutes(StartingSoonMinutes)) return Soon;
        return null;
    }

    /// <summary>Whole minutes until the start, rounded up like the frontend.</summary>
    public static int GetMinutesUntilStart(Event eventItem, DateTimeOffset now)
    {
        double minutes = (eventItem.StartTime - now).TotalMinutes;
        return Math.Max(0, (int)Math.Ceiling(minutes));
    }

    public static string JoinNames(IReadOnlyList<string> names)
    {
        if (names.Count <= 2) return string.Join(" and ", names);
        return $"{string.Join(", ", names.Take(names.Count - 1))} and {names[^1]}";
    }

    public static (string Title, string Body) Describe(
        Event eventItem,
        string status,
        IReadOnlyList<string> participantNames,
        DateTimeOffset now)
    {
        string people = JoinNames(participantNames);
        string verb = participantNames.Count == 1 ? "is" : "are";

        if (status == Live)
        {
            return (
                $"Live now: {eventItem.Name}",
                $"{people} {verb} competing at {eventItem.Location}.");
        }

        int minutes = GetMinutesUntilStart(eventItem, now);
        return (
            $"Starting in {minutes} min: {eventItem.Name}",
            $"{people} {verb} up next at {eventItem.Location}.");
    }
}
