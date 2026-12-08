using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using BeThere.Services.Push;
using BeThere.Tests.Infrastructure;
using MeetDb.Data;
using MeetM.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace BeThere.Tests;

public class PushEndpointTests : ApiTestBase
{
    private const string PhoneEndpoint = "https://web.push.apple.com/phone-1";

    // The test meet's 100m Dash starts at 9:00 AM Denver time (16:00 UTC).
    private static readonly DateTimeOffset EventStart =
        new(2026, 12, 12, 16, 0, 0, TimeSpan.Zero);

    private Task<HttpResponseMessage> SubscribeAsync(
        string meetCode,
        IEnumerable<int> participantIds,
        string endpoint = PhoneEndpoint)
    {
        return Client.PutAsJsonAsync("/bt/push/subscriptions", new
        {
            meetCode,
            endpoint,
            keys = new { p256dh = "BPublicKeyFromBrowser", auth = "authSecret" },
            participantIds,
        });
    }

    private async Task<int> RunSchedulerAsync(DateTimeOffset now)
    {
        using IServiceScope scope = Factory.Services.CreateScope();
        return await scope.ServiceProvider
            .GetRequiredService<PushAlertService>()
            .SendDueAlertsAsync(now);
    }

    private async Task<(Meet Meet, Event Event, Participant Participant)> CreateRegisteredAsync()
    {
        Meet meet = await CreateMeetAsync();
        Event eventItem = await CreateEventAsync(meet.Id);
        Participant participant = await CreateParticipantAsync(meet.Id);
        HttpResponseMessage response = await Client.PostAsJsonAsync(
            $"/bt/meet/{meet.Id}/registrations",
            new { participantId = participant.Id, eventId = eventItem.Id });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (meet, eventItem, participant);
    }

    [Fact]
    public async Task PublicKey_IsNotFoundWhenPushIsNotConfigured()
    {
        HttpResponseMessage response = await Client.GetAsync("/bt/push/public-key");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task PublicKey_IsReturnedWhenConfigured()
    {
        using var factory = new BeThereApiFactory { VapidPublicKey = "BTestPublicKey" };
        using HttpClient client = factory.CreateClient();

        JsonElement body = await client.GetFromJsonAsync<JsonElement>("/bt/push/public-key");

        Assert.Equal("BTestPublicKey", body.GetProperty("publicKey").GetString());
    }

    [Fact]
    public async Task Subscribe_RejectsUnknownMeetsAndNonHttpsEndpoints()
    {
        Meet meet = await CreateMeetAsync();

        HttpResponseMessage unknownMeet = await SubscribeAsync("ZZZZ", []);
        HttpResponseMessage plainHttp =
            await SubscribeAsync(meet.MeetCode, [], "http://push.example.com/x");

        Assert.Equal(HttpStatusCode.NotFound, unknownMeet.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, plainHttp.StatusCode);
    }

    [Fact]
    public async Task Subscribe_UpdatesTheSameRowAndDropsPeopleFromOtherMeets()
    {
        (Meet meet, _, Participant participant) = await CreateRegisteredAsync();
        Meet otherMeet = await CreateMeetAsync("Other Meet");
        Participant stranger = await CreateParticipantAsync(otherMeet.Id, "Stranger");

        await SubscribeAsync(meet.MeetCode.ToLowerInvariant(), []);
        HttpResponseMessage response =
            await SubscribeAsync(meet.MeetCode, [participant.Id, stranger.Id]);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using IServiceScope scope = Factory.Services.CreateScope();
        MeetDbContext context = scope.ServiceProvider.GetRequiredService<MeetDbContext>();
        PushSubscription saved = await context.PushSubscriptions.SingleAsync();
        Assert.Equal(participant.Id.ToString(), saved.FollowedParticipantIds);
    }

    [Fact]
    public async Task Scheduler_SendsStartingSoonThenLiveOnceEach()
    {
        (Meet meet, _, Participant participant) = await CreateRegisteredAsync();
        await SubscribeAsync(meet.MeetCode, [participant.Id]);

        Assert.Equal(0, await RunSchedulerAsync(EventStart.AddMinutes(-11)));
        Assert.Equal(1, await RunSchedulerAsync(EventStart.AddMinutes(-10)));
        Assert.Equal(0, await RunSchedulerAsync(EventStart.AddMinutes(-9)));
        Assert.Equal(1, await RunSchedulerAsync(EventStart));
        Assert.Equal(0, await RunSchedulerAsync(EventStart.AddMinutes(5)));
        Assert.Equal(0, await RunSchedulerAsync(EventStart.AddMinutes(45)));

        Assert.Equal(2, Factory.PushSender.Sent.Count);
        JsonElement soon = JsonDocument.Parse(Factory.PushSender.Sent[0].Payload).RootElement;
        JsonElement live = JsonDocument.Parse(Factory.PushSender.Sent[1].Payload).RootElement;
        Assert.Equal("Starting in 10 min: 100m Dash", soon.GetProperty("title").GetString());
        Assert.Equal("Maya Lopez is up next at Main Track.", soon.GetProperty("body").GetString());
        Assert.Equal($"/meet/{meet.MeetCode}", soon.GetProperty("url").GetString());
        Assert.Equal("Live now: 100m Dash", live.GetProperty("title").GetString());
        Assert.Equal("Maya Lopez is competing at Main Track.", live.GetProperty("body").GetString());
    }

    [Fact]
    public async Task Scheduler_SkipsPeopleThatAreNotFollowed()
    {
        (Meet meet, _, _) = await CreateRegisteredAsync();
        await SubscribeAsync(meet.MeetCode, []);

        Assert.Equal(0, await RunSchedulerAsync(EventStart));
        Assert.Empty(Factory.PushSender.Sent);
    }

    [Fact]
    public async Task Scheduler_RemovesExpiredSubscriptions()
    {
        (Meet meet, _, Participant participant) = await CreateRegisteredAsync();
        await SubscribeAsync(meet.MeetCode, [participant.Id]);
        Factory.PushSender.GoneEndpoints.Add(PhoneEndpoint);

        await RunSchedulerAsync(EventStart);

        using IServiceScope scope = Factory.Services.CreateScope();
        MeetDbContext context = scope.ServiceProvider.GetRequiredService<MeetDbContext>();
        Assert.Empty(await context.PushSubscriptions.ToListAsync());
    }

    [Fact]
    public async Task Unsubscribe_StopsAlerts()
    {
        (Meet meet, _, Participant participant) = await CreateRegisteredAsync();
        await SubscribeAsync(meet.MeetCode, [participant.Id]);

        HttpResponseMessage response = await Client.PostAsJsonAsync(
            "/bt/push/subscriptions/remove",
            new { meetCode = meet.MeetCode, endpoint = PhoneEndpoint });

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(0, await RunSchedulerAsync(EventStart));
    }
}
