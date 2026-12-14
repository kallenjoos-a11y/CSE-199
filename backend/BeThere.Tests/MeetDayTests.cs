using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using BeThere.Services.Push;
using BeThere.Tests.Infrastructure;
using MeetM.Models;
using Microsoft.Extensions.DependencyInjection;

namespace BeThere.Tests;

/// <summary>Meet-day controls: live, done, cancelled and delays, and the alerts they cause.</summary>
public class MeetDayTests : ApiTestBase
{
    private const string PhoneEndpoint = "https://web.push.apple.com/phone-1";

    // The test meet's 100m Dash starts at 9:00 AM Denver time (16:00 UTC).
    private static readonly DateTimeOffset EventStart =
        new(2026, 12, 12, 16, 0, 0, TimeSpan.Zero);

    private Task<HttpResponseMessage> SetStatusAsync(
        HttpClient client,
        Meet meet,
        Event eventItem,
        string status,
        int delayMinutes = 0,
        bool shiftLaterEvents = false)
    {
        return client.PutAsJsonAsync(
            $"/bt/meet/{meet.Id}/events/{eventItem.Id}/status",
            new { status, delayMinutes, shiftLaterEvents });
    }

    private async Task<int> RunSchedulerAsync(DateTimeOffset now)
    {
        using IServiceScope scope = Factory.Services.CreateScope();
        return await scope.ServiceProvider
            .GetRequiredService<PushAlertService>()
            .SendDueAlertsAsync(now);
    }

    private async Task<(Meet Meet, Event Event)> CreateFollowedEventAsync()
    {
        Meet meet = await CreateMeetAsync();
        Event eventItem = await CreateEventAsync(meet.Id);
        Participant participant = await CreateParticipantAsync(meet.Id);
        HttpResponseMessage registered = await Client.PostAsJsonAsync(
            $"/bt/meet/{meet.Id}/registrations",
            new { participantId = participant.Id, eventId = eventItem.Id });
        Assert.Equal(HttpStatusCode.Created, registered.StatusCode);

        HttpResponseMessage subscribed = await Client.PutAsJsonAsync("/bt/push/subscriptions", new
        {
            meetCode = meet.MeetCode,
            endpoint = PhoneEndpoint,
            keys = new { p256dh = "BPublicKeyFromBrowser", auth = "authSecret" },
            participantIds = new[] { participant.Id },
        });
        Assert.Equal(HttpStatusCode.OK, subscribed.StatusCode);

        return (meet, eventItem);
    }

    private string SentTitle(int index) =>
        JsonDocument.Parse(Factory.PushSender.Sent[index].Payload)
            .RootElement.GetProperty("title").GetString()!;

    [Fact]
    public async Task NewEvents_AreScheduledWithNoDelay()
    {
        Meet meet = await CreateMeetAsync();
        Event eventItem = await CreateEventAsync(meet.Id);

        Assert.Equal(EventStatuses.Scheduled, eventItem.Status);
        Assert.Equal(0, eventItem.DelayMinutes);
        Assert.Null(eventItem.StatusUpdatedAt);
    }

    [Fact]
    public async Task UpdateStatus_NeedsTheMeetsOrganizer()
    {
        Meet meet = await CreateMeetAsync();
        Event eventItem = await CreateEventAsync(meet.Id);
        using HttpClient stranger = await CreateOrganizerClientAsync("other@test.example");

        HttpResponseMessage anonymous = await SetStatusAsync(AnonymousClient, meet, eventItem, "live");
        HttpResponseMessage otherOrganizer = await SetStatusAsync(stranger, meet, eventItem, "live");

        Assert.Equal(HttpStatusCode.Unauthorized, anonymous.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, otherOrganizer.StatusCode);
    }

    [Fact]
    public async Task UpdateStatus_RejectsUnknownStatusesAndBadDelays()
    {
        Meet meet = await CreateMeetAsync();
        Event eventItem = await CreateEventAsync(meet.Id);

        HttpResponseMessage badStatus = await SetStatusAsync(Client, meet, eventItem, "paused");
        HttpResponseMessage negative = await SetStatusAsync(Client, meet, eventItem, "scheduled", -5);
        HttpResponseMessage tooLong = await SetStatusAsync(Client, meet, eventItem, "scheduled", 601);
        HttpResponseMessage missing = await Client.PutAsJsonAsync(
            $"/bt/meet/{meet.Id}/events/99999/status",
            new { status = "live", delayMinutes = 0 });

        Assert.Equal(HttpStatusCode.BadRequest, badStatus.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, negative.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, tooLong.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
    }

    [Fact]
    public async Task UpdateStatus_SavesAndSpectatorsSeeIt()
    {
        Meet meet = await CreateMeetAsync();
        Event eventItem = await CreateEventAsync(meet.Id);
        Factory.Clock.SetNow(EventStart.AddMinutes(-20));

        HttpResponseMessage response = await SetStatusAsync(Client, meet, eventItem, "scheduled", 15);
        List<Event> changed = (await response.Content.ReadFromJsonAsync<List<Event>>())!;
        Event seen = (await AnonymousClient.GetFromJsonAsync<Event>(
            $"/bt/meet/{meet.Id}/events/{eventItem.Id}"))!;

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Single(changed);
        Assert.Equal(15, seen.DelayMinutes);
        Assert.Equal("scheduled", seen.Status);
        Assert.Equal(EventStart.AddMinutes(-20), seen.StatusUpdatedAt);
    }

    [Fact]
    public async Task ShiftLaterEvents_MovesOnlyLaterScheduledEvents()
    {
        Meet meet = await CreateMeetAsync();
        Event earlier = await CreateEventAsync(meet.Id, "Long Jump", "2026-12-12T08:00:00-07:00", null);
        Event current = await CreateEventAsync(meet.Id, "100m Dash");
        Event later = await CreateEventAsync(meet.Id, "200m Dash", "2026-12-12T10:00:00-07:00", null);
        Event finished = await CreateEventAsync(meet.Id, "Shot Put", "2026-12-12T10:30:00-07:00", null);
        await SetStatusAsync(Client, meet, finished, "done");

        HttpResponseMessage response =
            await SetStatusAsync(Client, meet, current, "scheduled", 15, shiftLaterEvents: true);
        List<Event> changed = (await response.Content.ReadFromJsonAsync<List<Event>>())!;
        List<Event> events = (await Client.GetFromJsonAsync<List<Event>>(
            $"/bt/meet/{meet.Id}/events"))!;

        Assert.Equal([current.Id, later.Id], changed.Select(item => item.Id));
        Assert.Equal(0, events.Single(item => item.Id == earlier.Id).DelayMinutes);
        Assert.Equal(15, events.Single(item => item.Id == current.Id).DelayMinutes);
        Assert.Equal(15, events.Single(item => item.Id == later.Id).DelayMinutes);
        Assert.Equal(0, events.Single(item => item.Id == finished.Id).DelayMinutes);

        // Catching back up takes the same minutes off, never below zero.
        await SetStatusAsync(Client, meet, later, "scheduled", 5);
        await SetStatusAsync(Client, meet, current, "scheduled", 0, shiftLaterEvents: true);
        events = (await Client.GetFromJsonAsync<List<Event>>($"/bt/meet/{meet.Id}/events"))!;
        Assert.Equal(0, events.Single(item => item.Id == later.Id).DelayMinutes);
    }

    [Fact]
    public async Task MarkingLive_PushesRightAway()
    {
        (Meet meet, Event eventItem) = await CreateFollowedEventAsync();
        // Well before the printed start, so only the organizer's tap makes it live.
        Factory.Clock.SetNow(EventStart.AddMinutes(-40));

        await SetStatusAsync(Client, meet, eventItem, "live");

        Assert.Single(Factory.PushSender.Sent);
        Assert.Equal("Live now: 100m Dash", SentTitle(0));
        Assert.Equal(0, await RunSchedulerAsync(EventStart.AddMinutes(-39)));
    }

    [Fact]
    public async Task DoneAndCancelled_StopClockAlerts()
    {
        (Meet meet, Event eventItem) = await CreateFollowedEventAsync();
        Factory.Clock.SetNow(EventStart.AddMinutes(-30));

        await SetStatusAsync(Client, meet, eventItem, "cancelled");

        Assert.Equal(0, await RunSchedulerAsync(EventStart.AddMinutes(-5)));
        Assert.Equal(0, await RunSchedulerAsync(EventStart));
    }

    [Fact]
    public async Task Delay_AlertsOnceAndMovesTheClockAlerts()
    {
        (Meet meet, Event eventItem) = await CreateFollowedEventAsync();
        Factory.Clock.SetNow(EventStart.AddMinutes(-30));

        await SetStatusAsync(Client, meet, eventItem, "scheduled", 15);

        Assert.Single(Factory.PushSender.Sent);
        JsonElement delay = JsonDocument.Parse(Factory.PushSender.Sent[0].Payload).RootElement;
        Assert.Equal("Running 15 min late: 100m Dash", delay.GetProperty("title").GetString());
        Assert.Equal(
            "Now expected at 9:15 AM for Maya Lopez at Main Track.",
            delay.GetProperty("body").GetString());

        // Starting soon and live now follow the expected start, 9:15.
        Assert.Equal(0, await RunSchedulerAsync(EventStart.AddMinutes(-5)));
        Assert.Equal(1, await RunSchedulerAsync(EventStart.AddMinutes(5)));
        Assert.Equal("Starting in 10 min: 100m Dash", SentTitle(1));
        Assert.Equal(1, await RunSchedulerAsync(EventStart.AddMinutes(15)));
        Assert.Equal("Live now: 100m Dash", SentTitle(2));
    }

    [Fact]
    public async Task BiggerDelay_AlertsAgain()
    {
        (Meet meet, Event eventItem) = await CreateFollowedEventAsync();
        Factory.Clock.SetNow(EventStart.AddMinutes(-60));

        await SetStatusAsync(Client, meet, eventItem, "scheduled", 15);
        await SetStatusAsync(Client, meet, eventItem, "scheduled", 15);
        await SetStatusAsync(Client, meet, eventItem, "scheduled", 30);

        Assert.Equal(2, Factory.PushSender.Sent.Count);
        Assert.Equal("Running 30 min late: 100m Dash", SentTitle(1));
    }

    [Fact]
    public void Rules_OrganizerLiveExpiresAfterThreeHours()
    {
        var eventItem = new Event
        {
            StartTime = EventStart,
            Status = EventStatuses.Live,
            StatusUpdatedAt = EventStart,
        };

        Assert.Equal("live", PushAlertRules.GetEventStatus(eventItem, EventStart.AddHours(2)));
        Assert.Null(PushAlertRules.GetEventStatus(eventItem, EventStart.AddHours(3)));
    }
}
