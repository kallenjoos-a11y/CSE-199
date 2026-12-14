using System.Net;
using System.Net.Http.Json;
using BeThere.Tests.Infrastructure;
using MeetM.Models;

namespace BeThere.Tests;

public class DraftMeetTests : ApiTestBase
{
    [Fact]
    public async Task NewMeets_StartAsDrafts()
    {
        Meet meet = await CreateMeetAsync(publish: false);

        Assert.False(meet.IsPublished);
    }

    [Fact]
    public async Task Drafts_AreHiddenFromSpectators()
    {
        Meet meet = await CreateMeetAsync(publish: false);
        await CreateEventAsync(meet.Id);

        foreach (string path in SpectatorPaths(meet))
        {
            HttpResponseMessage response = await AnonymousClient.GetAsync(path);
            Assert.True(response.StatusCode == HttpStatusCode.NotFound, $"{path} gave {response.StatusCode}");
        }
    }

    [Fact]
    public async Task Drafts_AreHiddenFromOtherOrganizers()
    {
        Meet meet = await CreateMeetAsync(publish: false);
        using HttpClient other = await CreateOrganizerClientAsync("other@test.example");

        Assert.Equal(HttpStatusCode.NotFound,
            (await other.GetAsync($"/bt/meet/code/{meet.MeetCode}")).StatusCode);
    }

    [Fact]
    public async Task Drafts_AreVisibleToTheirOrganizer()
    {
        Meet meet = await CreateMeetAsync(publish: false);
        await CreateEventAsync(meet.Id);

        foreach (string path in SpectatorPaths(meet))
        {
            HttpResponseMessage response = await Client.GetAsync(path);
            Assert.True(response.StatusCode == HttpStatusCode.OK, $"{path} gave {response.StatusCode}");
        }
    }

    [Fact]
    public async Task Publishing_ShowsTheMeet_AndUnpublishingHidesItAgain()
    {
        Meet meet = await CreateMeetAsync(publish: false);
        string byCode = $"/bt/meet/code/{meet.MeetCode}";

        await Client.PutAsJsonAsync($"/bt/meet/{meet.Id}/published", new { isPublished = true });
        Assert.Equal(HttpStatusCode.OK, (await AnonymousClient.GetAsync(byCode)).StatusCode);

        HttpResponseMessage unpublish = await Client.PutAsJsonAsync(
            $"/bt/meet/{meet.Id}/published",
            new { isPublished = false });
        Meet draft = (await unpublish.Content.ReadFromJsonAsync<Meet>())!;

        Assert.False(draft.IsPublished);
        Assert.Equal(HttpStatusCode.NotFound, (await AnonymousClient.GetAsync(byCode)).StatusCode);
    }

    [Fact]
    public async Task UpdatingAMeet_KeepsItsPublishedState()
    {
        Meet meet = await CreateMeetAsync();

        HttpResponseMessage response = await Client.PutAsJsonAsync(
            $"/bt/meet/{meet.Id}",
            ValidMeet("Renamed"));
        Meet updated = (await response.Content.ReadFromJsonAsync<Meet>())!;

        Assert.True(updated.IsPublished);
    }

    [Fact]
    public async Task PushAlerts_CannotBeTurnedOnForADraft()
    {
        Meet meet = await CreateMeetAsync(publish: false);

        HttpResponseMessage response = await AnonymousClient.PutAsJsonAsync(
            "/bt/push/subscriptions",
            new
            {
                meetCode = meet.MeetCode,
                endpoint = "https://push.example.com/abc",
                keys = new { p256dh = "key", auth = "secret" },
                participantIds = Array.Empty<int>()
            });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Sports_AreListedForTheCreateMeetForm()
    {
        List<SportResponse> sports =
            (await AnonymousClient.GetFromJsonAsync<List<SportResponse>>("/bt/sports"))!;

        Assert.Equal(
            new[] { "track", "swim", "gymnastics", "dance" },
            sports.Select(sport => sport.Sport));
        Assert.Contains(sports.Single(sport => sport.Sport == "dance").Fields,
            field => field.Key == "order");
    }

    private record SportResponse(string Sport, string Name, List<FieldResponse> Fields);

    private record FieldResponse(string Key, string Label);

    private static IEnumerable<string> SpectatorPaths(Meet meet) => new[]
    {
        $"/bt/meet/code/{meet.MeetCode}",
        $"/bt/meet/{meet.Id}",
        $"/bt/meet/{meet.Id}/events",
        $"/bt/meet/{meet.Id}/participants",
        $"/bt/meet/{meet.Id}/registrations",
    };
}
