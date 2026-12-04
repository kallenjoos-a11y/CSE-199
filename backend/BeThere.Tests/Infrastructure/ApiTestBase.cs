using System.Net;
using System.Net.Http.Json;
using MeetM.Models;

namespace BeThere.Tests.Infrastructure;

/// <summary>
/// Gives every test class a fresh API and database, plus helpers for creating
/// the meets, events, and participants most tests need as setup.
/// </summary>
public abstract class ApiTestBase : IDisposable
{
    protected BeThereApiFactory Factory { get; }
    protected HttpClient Client { get; }

    protected ApiTestBase()
        : this(new BeThereApiFactory())
    {
    }

    protected ApiTestBase(BeThereApiFactory factory)
    {
        Factory = factory;
        Client = factory.CreateClient();
    }

    protected static object ValidMeet(string name = "Test Meet") => new
    {
        name,
        location = "Test Stadium",
        startDate = "2026-12-12",
        endDate = "2026-12-13",
        timeZoneId = "America/Denver"
    };

    protected async Task<Meet> CreateMeetAsync(string name = "Test Meet")
    {
        HttpResponseMessage response =
            await Client.PostAsJsonAsync("/bt/meet", ValidMeet(name));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        return (await response.Content.ReadFromJsonAsync<Meet>())!;
    }

    protected async Task<Event> CreateEventAsync(
        int meetId,
        string name = "100m Dash",
        string startTime = "2026-12-12T09:00:00-07:00",
        string? endTime = "2026-12-12T09:45:00-07:00")
    {
        HttpResponseMessage response = await Client.PostAsJsonAsync(
            $"/bt/meet/{meetId}/events",
            new { name, startTime, endTime, location = "Main Track" });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        return (await response.Content.ReadFromJsonAsync<Event>())!;
    }

    protected async Task<Participant> CreateParticipantAsync(
        int meetId,
        string name = "Maya Lopez")
    {
        HttpResponseMessage response = await Client.PostAsJsonAsync(
            $"/bt/meet/{meetId}/participants",
            new { name, team = "Aurora TC" });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        return (await response.Content.ReadFromJsonAsync<Participant>())!;
    }

    public void Dispose()
    {
        Client.Dispose();
        Factory.Dispose();
        GC.SuppressFinalize(this);
    }
}
