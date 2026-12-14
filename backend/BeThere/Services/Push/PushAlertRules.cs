using System.Globalization;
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

    /// <summary>
    /// An event an organizer marked live stops counting as live after this
    /// long, in case nobody marks it done.
    /// </summary>
    public const int OrganizerLiveHours = 3;

    public const string Soon = "soon";
    public const string Live = "live";

    /// <summary>Delay alerts are keyed by amount ("delay:15"), so a bigger delay alerts again.</summary>
    public const string DelayPrefix = "delay:";

    public static DateTimeOffset GetExpectedStart(Event eventItem) =>
        eventItem.StartTime.AddMinutes(eventItem.DelayMinutes);

    public static DateTimeOffset GetExpectedEnd(Event eventItem) =>
        (eventItem.EndTime ?? eventItem.StartTime.AddMinutes(DefaultLiveMinutes))
            .AddMinutes(eventItem.DelayMinutes);

    /// <summary>
    /// Returns "live", "soon" or null for one event at the given moment. What
    /// the organizer set wins; otherwise the clock decides, using the
    /// expected start (schedule time plus any delay).
    /// </summary>
    public static string? GetEventStatus(Event eventItem, DateTimeOffset now)
    {
        switch (eventItem.Status)
        {
            case EventStatuses.Done:
            case EventStatuses.Cancelled:
                return null;
            case EventStatuses.Live:
                DateTimeOffset since = eventItem.StatusUpdatedAt ?? GetExpectedStart(eventItem);
                return now < since.AddHours(OrganizerLiveHours) ? Live : null;
        }

        DateTimeOffset start = GetExpectedStart(eventItem);
        DateTimeOffset end = GetExpectedEnd(eventItem);

        if (now >= start && now < end) return Live;
        if (now < start && start - now <= TimeSpan.FromMinutes(StartingSoonMinutes)) return Soon;
        return null;
    }

    /// <summary>
    /// "delay:N" while a scheduled event is running N minutes late and has not
    /// started yet, otherwise null.
    /// </summary>
    public static string? GetDelayStatus(Event eventItem, DateTimeOffset now)
    {
        if (eventItem.Status != EventStatuses.Scheduled) return null;
        if (eventItem.DelayMinutes <= 0) return null;
        if (now >= GetExpectedStart(eventItem)) return null;
        return $"{DelayPrefix}{eventItem.DelayMinutes}";
    }

    /// <summary>Every alert one event has due now, delay first.</summary>
    public static IEnumerable<string> GetDueStatuses(Event eventItem, DateTimeOffset now)
    {
        string? delay = GetDelayStatus(eventItem, now);
        if (delay != null) yield return delay;

        string? status = GetEventStatus(eventItem, now);
        if (status != null) yield return status;
    }

    /// <summary>Whole minutes until the expected start, rounded up like the frontend.</summary>
    public static int GetMinutesUntilStart(Event eventItem, DateTimeOffset now)
    {
        double minutes = (GetExpectedStart(eventItem) - now).TotalMinutes;
        return Math.Max(0, (int)Math.Ceiling(minutes));
    }

    /// <summary>"10:15 AM" in the meet's time zone, like the frontend's formatter.</summary>
    public static string FormatClock(DateTimeOffset time, string timeZoneId)
    {
        DateTimeOffset local = time;
        try
        {
            TimeZoneInfo zone = TimeZoneInfo.FindSystemTimeZoneById(timeZoneId);
            local = TimeZoneInfo.ConvertTime(time, zone);
        }
        catch (Exception exception) when (
            exception is TimeZoneNotFoundException or InvalidTimeZoneException)
        {
            // Fall back to UTC rather than failing the alert.
        }

        return local.ToString("h:mm tt", CultureInfo.InvariantCulture);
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
        DateTimeOffset now,
        string timeZoneId)
    {
        string people = JoinNames(participantNames);
        string verb = participantNames.Count == 1 ? "is" : "are";

        if (status == Live)
        {
            return (
                $"Live now: {eventItem.Name}",
                $"{people} {verb} competing at {eventItem.Location}.");
        }

        if (status.StartsWith(DelayPrefix, StringComparison.Ordinal))
        {
            string expected = FormatClock(GetExpectedStart(eventItem), timeZoneId);
            return (
                $"Running {eventItem.DelayMinutes} min late: {eventItem.Name}",
                $"Now expected at {expected} for {people} at {eventItem.Location}.");
        }

        int minutes = GetMinutesUntilStart(eventItem, now);
        return (
            $"Starting in {minutes} min: {eventItem.Name}",
            $"{people} {verb} up next at {eventItem.Location}.");
    }
}
