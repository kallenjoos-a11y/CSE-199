using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using BeThere.Dtos;
using BeThere.Tests.Infrastructure;
using MeetM.Models;

namespace BeThere.Tests;

public class ImportTests : ApiTestBase
{
    private static object Draft() => new
    {
        events = new object[]
        {
            new { key = "e1", name = "100m Dash", date = "2026-12-12", start = "09:00", end = "09:45", location = "Main Track", details = new { heat = 2 } },
            new { key = "e2", name = "Long Jump", date = "2026-12-12", start = "10:30", end = (string?)null, location = "Field A", details = (object?)null },
        },
        people = new object[]
        {
            new { key = "p1", name = "Maya Lopez", team = "Aurora TC" },
            new { key = "p2", name = "Theo Park", team = (string?)null },
        },
        entries = new object[]
        {
            new { personKey = "p1", eventKey = "e1", details = new { lane = 5 } },
            new { personKey = "p1", eventKey = "e2", details = (object?)null },
            new { personKey = "p2", eventKey = "e1", details = new { lane = 6 } },
        },
    };

    private Task<HttpResponseMessage> ImportAsync(HttpClient client, int meetId, object draft) =>
        client.PostAsJsonAsync($"/bt/meet/{meetId}/import", draft);

    [Fact]
    public async Task Import_SavesEventsPeopleAndEntriesOnTheMeetClock()
    {
        Meet meet = await CreateMeetAsync();

        HttpResponseMessage response = await ImportAsync(Client, meet.Id, Draft());
        MeetImportResult result = (await response.Content.ReadFromJsonAsync<MeetImportResult>())!;

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(new MeetImportResult(2, 0, 2, 0, 3, 0), result);

        List<Event> events = (await Client.GetFromJsonAsync<List<Event>>($"/bt/meet/{meet.Id}/events"))!;
        Event dash = events.Single(item => item.Name == "100m Dash");
        Assert.Equal(new DateTimeOffset(2026, 12, 12, 16, 0, 0, TimeSpan.Zero), dash.StartTime);
        Assert.Equal(2, dash.Details!["heat"].GetInt32());

        List<Registration> entries = (await Client.GetFromJsonAsync<List<Registration>>($"/bt/meet/{meet.Id}/registrations"))!;
        Assert.Equal(3, entries.Count);
        Assert.Contains(entries, entry => entry.Details?["lane"].GetInt32() == 6);
    }

    [Fact]
    public async Task Import_TwiceReusesWhatIsAlreadyThere()
    {
        Meet meet = await CreateMeetAsync();
        await ImportAsync(Client, meet.Id, Draft());

        HttpResponseMessage response = await ImportAsync(Client, meet.Id, Draft());
        MeetImportResult result = (await response.Content.ReadFromJsonAsync<MeetImportResult>())!;

        Assert.Equal(new MeetImportResult(0, 2, 0, 2, 0, 3), result);
        List<Event> events = (await Client.GetFromJsonAsync<List<Event>>($"/bt/meet/{meet.Id}/events"))!;
        Assert.Equal(2, events.Count);
    }

    [Fact]
    public async Task Import_WithAnyProblemSavesNothing()
    {
        Meet meet = await CreateMeetAsync();
        var draft = new
        {
            events = new object[]
            {
                new { key = "e1", name = "100m Dash", date = "2026-12-12", start = "09:00", location = "Main Track" },
                new { key = "e2", name = "Mile", date = "12/12/2026", start = "9am", location = "", details = new { lane = 3 } },
            },
            people = new object[] { new { key = "p1", name = "Maya Lopez" } },
            entries = new object[] { new { personKey = "p1", eventKey = "e9" } },
        };

        HttpResponseMessage response = await ImportAsync(Client, meet.Id, draft);
        JsonElement problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        JsonElement errors = problem.GetProperty("errors");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True(errors.TryGetProperty("events[1].date", out _));
        Assert.True(errors.TryGetProperty("events[1].start", out _));
        Assert.True(errors.TryGetProperty("events[1].location", out _));
        Assert.True(errors.TryGetProperty("events[1].details", out _));
        Assert.True(errors.TryGetProperty("entries[0].eventKey", out _));
        List<Event> events = (await Client.GetFromJsonAsync<List<Event>>($"/bt/meet/{meet.Id}/events"))!;
        Assert.Empty(events);
    }

    [Fact]
    public async Task Import_NeedsTheMeetsOrganizer()
    {
        Meet meet = await CreateMeetAsync();
        using HttpClient stranger = await CreateOrganizerClientAsync("other@test.example");

        HttpResponseMessage anonymous = await ImportAsync(AnonymousClient, meet.Id, Draft());
        HttpResponseMessage otherOrganizer = await ImportAsync(stranger, meet.Id, Draft());
        HttpResponseMessage missing = await ImportAsync(Client, 99999, Draft());

        Assert.Equal(HttpStatusCode.Unauthorized, anonymous.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, otherOrganizer.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
    }
}
