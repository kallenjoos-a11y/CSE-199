using System.Text.Json;
using MeetDb.Data;
using MeetM.Models;
using Microsoft.EntityFrameworkCore;

namespace BeThere.Services.Push;

/// <summary>
/// One pass of the push scheduler: finds followed people's events that are
/// starting soon or live right now and sends each subscribed browser one push
/// per event and status. SentPushAlerts remembers what was sent, so running
/// this every 30 seconds (or after a restart) never repeats an alert.
/// </summary>
public class PushAlertService
{
    private static readonly JsonSerializerOptions JsonOptions =
        new(JsonSerializerDefaults.Web);

    private readonly MeetDbContext _context;
    private readonly IPushSender _sender;
    private readonly ILogger<PushAlertService> _logger;

    public PushAlertService(
        MeetDbContext context,
        IPushSender sender,
        ILogger<PushAlertService> logger)
    {
        _context = context;
        _sender = sender;
        _logger = logger;
    }

    /// <summary>
    /// Sends every alert that is due at <paramref name="now"/>, for one meet
    /// or all of them. Returns how many were sent.
    /// </summary>
    public async Task<int> SendDueAlertsAsync(
        DateTimeOffset now,
        CancellationToken cancellationToken = default,
        int? meetId = null)
    {
        List<PushSubscription> subscriptions = await _context.PushSubscriptions
            .Include(subscription => subscription.Meet)
            .Include(subscription => subscription.SentAlerts)
            // A meet taken back to a draft stops alerting until it is published again.
            .Where(subscription => subscription.Meet.IsPublished)
            .Where(subscription => meetId == null || subscription.MeetId == meetId)
            .ToListAsync(cancellationToken);

        int sentCount = 0;

        foreach (IGrouping<int, PushSubscription> meetGroup in
            subscriptions.GroupBy(subscription => subscription.MeetId))
        {
            // SQLite cannot compare DateTimeOffset values in a query, so the
            // meet's events are loaded and checked here. A meet has at most a
            // few hundred events, so this stays cheap.
            List<(Event Event, string Status)> dueEvents = (await _context.Events
                    .Where(eventItem => eventItem.MeetId == meetGroup.Key)
                    .ToListAsync(cancellationToken))
                .SelectMany(eventItem => PushAlertRules.GetDueStatuses(eventItem, now)
                    .Select(status => (eventItem, status)))
                .ToList();

            if (dueEvents.Count == 0) continue;

            List<int> dueEventIds = dueEvents.Select(item => item.Event.Id).ToList();
            List<Registration> registrations = await _context.Registrations
                .Include(registration => registration.Participant)
                .Where(registration => dueEventIds.Contains(registration.EventId))
                .ToListAsync(cancellationToken);

            foreach (PushSubscription subscription in meetGroup)
            {
                sentCount += await SendForSubscriptionAsync(
                    subscription, dueEvents, registrations, now, cancellationToken);
            }
        }

        await _context.SaveChangesAsync(cancellationToken);
        return sentCount;
    }

    private async Task<int> SendForSubscriptionAsync(
        PushSubscription subscription,
        List<(Event Event, string Status)> dueEvents,
        List<Registration> registrations,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        HashSet<int> followedIds = subscription.GetFollowedParticipantIds().ToHashSet();
        if (followedIds.Count == 0) return 0;

        int sentCount = 0;

        // Soonest first, like the in-app alert strip.
        foreach ((Event eventItem, string status) in
            dueEvents.OrderBy(item => PushAlertRules.GetExpectedStart(item.Event)))
        {
            bool alreadySent = subscription.SentAlerts.Any(sentAlert =>
                sentAlert.EventId == eventItem.Id && sentAlert.Status == status);
            if (alreadySent) continue;

            List<string> names = registrations
                .Where(registration =>
                    registration.EventId == eventItem.Id &&
                    followedIds.Contains(registration.ParticipantId))
                .OrderBy(registration => registration.ParticipantId)
                .Select(registration => registration.Participant.Name)
                .ToList();
            if (names.Count == 0) continue;

            (string title, string body) =
                PushAlertRules.Describe(
                    eventItem, status, names, now, subscription.Meet.TimeZoneId);
            string meetCode = subscription.Meet.MeetCode;
            string payload = JsonSerializer.Serialize(new
            {
                title,
                body,
                // Same tag as the open app uses, so the phone shows one
                // notification even if both fire.
                tag = $"{meetCode}:{eventItem.Id}:{status}",
                url = $"/meet/{Uri.EscapeDataString(meetCode)}",
            }, JsonOptions);

            PushSendResult result =
                await _sender.SendAsync(subscription, payload, cancellationToken);

            if (result == PushSendResult.Gone)
            {
                // The phone turned notifications off or the subscription
                // expired. Forget it; the app re-subscribes if alerts come back on.
                _logger.LogInformation(
                    "Removing expired push subscription {Id}", subscription.Id);
                _context.PushSubscriptions.Remove(subscription);
                return sentCount;
            }

            if (result == PushSendResult.Sent)
            {
                subscription.SentAlerts.Add(new SentPushAlert
                {
                    EventId = eventItem.Id,
                    Status = status,
                    SentAt = now,
                });
                sentCount++;
            }
        }

        return sentCount;
    }
}
