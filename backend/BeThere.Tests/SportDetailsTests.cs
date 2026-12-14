using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using BeThere.Tests.Infrastructure;
using MeetM.Models;

namespace BeThere.Tests;

/// <summary>
/// Covers the meet's sport and the optional Details on events and
/// registrations, which the API checks against the sport's template.
/// </summary>
public class SportDetailsTests : ApiTestBase
{
    private async Task<Meet> CreateMeetWithSportAsync(string sport)
    {
        HttpResponseMessage response = await Client.PostAsJsonAsync("/bt/meet", new
        {
            name = "Sport Meet",
            location = "Test Venue",
            startDate = "2026-12-12",
            endDate = "2026-12-12",
            timeZoneId = "America/Denver",
            sport
        });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        return (await response.Content.ReadFromJsonAsync<Meet>())!;
    }

    private Task<HttpResponseMessage> PostEventAsync(int meetId, object? details)
    {
        return Client.PostAsJsonAsync($"/bt/meet/{meetId}/events", new
        {
            name = "100m Dash",
            startTime = "2026-12-12T09:00:00-07:00",
            location = "Main Track",
            details
        });
    }

    private async Task<string> ReadErrorsAsync(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        return await response.Content.ReadAsStringAsync();
    }

    [Fact]
    public async Task CreateMeet_DefaultsToTrackAndReturnsItsDetailFields()
    {
        Meet meet = await CreateMeetAsync();

        Assert.Equal("track", meet.Sport);

        using JsonDocument json = JsonDocument.Parse(
            await Client.GetStringAsync($"/bt/meet/code/{meet.MeetCode}"));
        JsonElement fields = json.RootElement.GetProperty("detailFields");
        Assert.Equal(
            new[] { "heat:Heat:Event", "lane:Lane:Registration" },
            fields.EnumerateArray().Select(field =>
                $"{field.GetProperty("key").GetString()}:" +
                $"{field.GetProperty("label").GetString()}:" +
                $"{field.GetProperty("level").GetString()}"));
    }

    [Fact]
    public async Task CreateMeet_AcceptsAKnownSportInAnyCase()
    {
        Meet meet = await CreateMeetWithSportAsync("Dance");

        Assert.Equal("dance", meet.Sport);
    }

    [Fact]
    public async Task CreateMeet_RejectsAnUnknownSport()
    {
        HttpResponseMessage response = await Client.PostAsJsonAsync("/bt/meet", new
        {
            name = "Sport Meet",
            location = "Test Venue",
            startDate = "2026-12-12",
            endDate = "2026-12-12",
            timeZoneId = "America/Denver",
            sport = "curling"
        });

        Assert.Contains("Unknown sport", await ReadErrorsAsync(response));
    }

    [Fact]
    public async Task CreateEvent_SavesAHeatForATrackMeet()
    {
        Meet meet = await CreateMeetAsync();

        HttpResponseMessage response = await PostEventAsync(meet.Id, new { heat = 3 });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Event created = (await response.Content.ReadFromJsonAsync<Event>())!;
        Event fetched = (await Client.GetFromJsonAsync<Event>(
            $"/bt/meet/{meet.Id}/events/{created.Id}"))!;
        Assert.Equal(3, fetched.Details!["heat"].GetInt32());
    }

    [Fact]
    public async Task CreateEvent_WithoutDetailsStoresNull()
    {
        Meet meet = await CreateMeetAsync();

        Event created = await CreateEventAsync(meet.Id);

        Assert.Null(created.Details);
    }

    [Fact]
    public async Task CreateEvent_DropsNullValuesAndStoresNullWhenNothingIsLeft()
    {
        Meet meet = await CreateMeetAsync();

        HttpResponseMessage response = await PostEventAsync(
            meet.Id,
            new Dictionary<string, object?> { ["heat"] = null });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Event created = (await response.Content.ReadFromJsonAsync<Event>())!;
        Assert.Null(created.Details);
    }

    [Fact]
    public async Task CreateEvent_RejectsAFieldTheSportDoesNotUse()
    {
        Meet meet = await CreateMeetAsync();

        HttpResponseMessage response = await PostEventAsync(meet.Id, new { studio = "A" });

        Assert.Contains("is not a detail used in Track and field", await ReadErrorsAsync(response));
    }

    [Fact]
    public async Task CreateEvent_RejectsARegistrationFieldOnTheEvent()
    {
        Meet meet = await CreateMeetAsync();

        HttpResponseMessage response = await PostEventAsync(meet.Id, new { lane = 5 });

        Assert.Contains("Lane belongs on each registration", await ReadErrorsAsync(response));
    }

    [Theory]
    [InlineData("\"three\"")]
    [InlineData("0")]
    [InlineData("2.5")]
    public async Task CreateEvent_RejectsAHeatThatIsNotAPositiveWholeNumber(string heatJson)
    {
        Meet meet = await CreateMeetAsync();

        HttpResponseMessage response = await PostEventAsync(
            meet.Id,
            JsonDocument.Parse($"{{\"heat\": {heatJson}}}").RootElement);

        Assert.Contains("Heat must be a whole number", await ReadErrorsAsync(response));
    }

    [Fact]
    public async Task CreateEvent_TrimsTextDetailsForADanceMeet()
    {
        Meet meet = await CreateMeetWithSportAsync("dance");

        HttpResponseMessage response = await PostEventAsync(
            meet.Id,
            new { studio = "  Studio B ", category = "Teen" });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Event created = (await response.Content.ReadFromJsonAsync<Event>())!;
        Assert.Equal("Studio B", created.Details!["studio"].GetString());
        Assert.Equal("Teen", created.Details!["category"].GetString());
    }

    [Fact]
    public async Task CreateEvent_RejectsAHeatForADanceMeet()
    {
        Meet meet = await CreateMeetWithSportAsync("dance");

        HttpResponseMessage response = await PostEventAsync(meet.Id, new { heat = 1 });

        Assert.Contains("is not a detail used in Dance", await ReadErrorsAsync(response));
    }

    [Fact]
    public async Task UpdateEvent_ReplacesAndClearsDetails()
    {
        Meet meet = await CreateMeetAsync();
        HttpResponseMessage createResponse = await PostEventAsync(meet.Id, new { heat = 1 });
        Event created = (await createResponse.Content.ReadFromJsonAsync<Event>())!;

        HttpResponseMessage update = await Client.PutAsJsonAsync(
            $"/bt/meet/{meet.Id}/events/{created.Id}",
            new
            {
                name = "100m Dash",
                startTime = "2026-12-12T09:00:00-07:00",
                location = "Main Track",
                details = new { heat = 4 }
            });
        Assert.Equal(HttpStatusCode.OK, update.StatusCode);
        Assert.Equal(4, (await update.Content.ReadFromJsonAsync<Event>())!
            .Details!["heat"].GetInt32());

        HttpResponseMessage clear = await Client.PutAsJsonAsync(
            $"/bt/meet/{meet.Id}/events/{created.Id}",
            new
            {
                name = "100m Dash",
                startTime = "2026-12-12T09:00:00-07:00",
                location = "Main Track"
            });
        Assert.Equal(HttpStatusCode.OK, clear.StatusCode);
        Event fetched = (await Client.GetFromJsonAsync<Event>(
            $"/bt/meet/{meet.Id}/events/{created.Id}"))!;
        Assert.Null(fetched.Details);
    }

    [Fact]
    public async Task CreateEvent_WithDetailsReturnsNotFoundForUnknownMeet()
    {
        HttpResponseMessage response = await PostEventAsync(9999, new { heat = 1 });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task CreateRegistration_SavesALane()
    {
        Meet meet = await CreateMeetAsync();
        Event eventItem = await CreateEventAsync(meet.Id);
        Participant participant = await CreateParticipantAsync(meet.Id);

        HttpResponseMessage response = await Client.PostAsJsonAsync(
            $"/bt/meet/{meet.Id}/registrations",
            new
            {
                participantId = participant.Id,
                eventId = eventItem.Id,
                details = new { lane = 5 }
            });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        List<Registration> registrations = (await Client.GetFromJsonAsync<List<Registration>>(
            $"/bt/meet/{meet.Id}/registrations"))!;
        Assert.Equal(5, Assert.Single(registrations).Details!["lane"].GetInt32());
    }

    private async Task<(Meet Meet, Registration Registration)> CreateEntryWithLaneAsync(int lane)
    {
        Meet meet = await CreateMeetAsync();
        Event eventItem = await CreateEventAsync(meet.Id);
        Participant participant = await CreateParticipantAsync(meet.Id);
        HttpResponseMessage response = await Client.PostAsJsonAsync(
            $"/bt/meet/{meet.Id}/registrations",
            new { participantId = participant.Id, eventId = eventItem.Id, details = new { lane } });

        return (meet, (await response.Content.ReadFromJsonAsync<Registration>())!);
    }

    [Fact]
    public async Task UpdateRegistration_ChangesTheLaneOnly()
    {
        (Meet meet, Registration entry) = await CreateEntryWithLaneAsync(5);
        Participant someoneElse = await CreateParticipantAsync(meet.Id, "Sam Rivera");

        HttpResponseMessage response = await Client.PutAsJsonAsync(
            $"/bt/meet/{meet.Id}/registrations/{entry.Id}",
            new { participantId = someoneElse.Id, details = new { lane = 2 } });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Registration updated = (await response.Content.ReadFromJsonAsync<Registration>())!;
        Assert.Equal(2, updated.Details!["lane"].GetInt32());
        Assert.Equal(entry.ParticipantId, updated.ParticipantId);
        Assert.Equal(entry.EventId, updated.EventId);
    }

    [Fact]
    public async Task UpdateRegistration_ClearsTheLane()
    {
        (Meet meet, Registration entry) = await CreateEntryWithLaneAsync(5);

        HttpResponseMessage response = await Client.PutAsJsonAsync(
            $"/bt/meet/{meet.Id}/registrations/{entry.Id}",
            new { details = new { lane = (int?)null } });

        Registration updated = (await response.Content.ReadFromJsonAsync<Registration>())!;
        Assert.Null(updated.Details);
    }

    [Fact]
    public async Task UpdateRegistration_RejectsAnEventField()
    {
        (Meet meet, Registration entry) = await CreateEntryWithLaneAsync(5);

        HttpResponseMessage response = await Client.PutAsJsonAsync(
            $"/bt/meet/{meet.Id}/registrations/{entry.Id}",
            new { details = new { heat = 2 } });

        Assert.Contains("Heat belongs on the event", await ReadErrorsAsync(response));
    }

    [Fact]
    public async Task UpdateRegistration_ReturnsNotFoundForAnEntryInAnotherMeet()
    {
        (_, Registration entry) = await CreateEntryWithLaneAsync(5);
        Meet otherMeet = await CreateMeetAsync("Other");

        HttpResponseMessage response = await Client.PutAsJsonAsync(
            $"/bt/meet/{otherMeet.Id}/registrations/{entry.Id}",
            new { details = new { lane = 1 } });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task CreateRegistration_RejectsAnEventFieldOnTheRegistration()
    {
        Meet meet = await CreateMeetAsync();
        Event eventItem = await CreateEventAsync(meet.Id);
        Participant participant = await CreateParticipantAsync(meet.Id);

        HttpResponseMessage response = await Client.PostAsJsonAsync(
            $"/bt/meet/{meet.Id}/registrations",
            new
            {
                participantId = participant.Id,
                eventId = eventItem.Id,
                details = new { heat = 2 }
            });

        Assert.Contains("Heat belongs on the event", await ReadErrorsAsync(response));
    }

    [Fact]
    public async Task UpdateMeet_BlocksASportChangeWhileDetailsExist()
    {
        Meet meet = await CreateMeetAsync();
        await PostEventAsync(meet.Id, new { heat = 2 });

        HttpResponseMessage response = await Client.PutAsJsonAsync(
            $"/bt/meet/{meet.Id}",
            new
            {
                name = "Test Meet",
                location = "Test Stadium",
                startDate = "2026-12-12",
                endDate = "2026-12-13",
                timeZoneId = "America/Denver",
                sport = "dance"
            });

        Assert.Contains("before changing its sport", await ReadErrorsAsync(response));
    }

    [Fact]
    public async Task UpdateMeet_ChangesTheSportWhenNoDetailsExist()
    {
        Meet meet = await CreateMeetAsync();
        await CreateEventAsync(meet.Id);

        HttpResponseMessage response = await Client.PutAsJsonAsync(
            $"/bt/meet/{meet.Id}",
            new
            {
                name = "Test Meet",
                location = "Test Stadium",
                startDate = "2026-12-12",
                endDate = "2026-12-13",
                timeZoneId = "America/Denver",
                sport = "swim"
            });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("swim", (await response.Content.ReadFromJsonAsync<Meet>())!.Sport);
    }
}
