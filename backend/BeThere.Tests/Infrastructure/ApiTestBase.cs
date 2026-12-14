using System.Net;
using System.Net.Http.Json;
using BeThere.Auth;
using MeetM.Models;
using Microsoft.Extensions.DependencyInjection;

namespace BeThere.Tests.Infrastructure;

/// <summary>
/// Gives every test class a fresh API and database, plus helpers for creating
/// the meets, events, and participants most tests need as setup.
/// </summary>
public abstract class ApiTestBase : IDisposable
{
    public const string OrganizerEmail = "organizer@test.example";
    public const string OrganizerPassword = "correct-horse-battery";

    protected BeThereApiFactory Factory { get; }

    /// <summary>Signed in as the organizer who creates (and so owns) the test meets.</summary>
    protected HttpClient Client { get; }

    /// <summary>Nobody signed in, like a spectator's browser.</summary>
    protected HttpClient AnonymousClient { get; }

    protected ApiTestBase()
        : this(new BeThereApiFactory())
    {
    }

    protected ApiTestBase(BeThereApiFactory factory)
    {
        Factory = factory;
        Client = CreateOrganizerClientAsync(OrganizerEmail).GetAwaiter().GetResult();
        AnonymousClient = factory.CreateClient();
    }

    /// <summary>Creates an organizer account and returns a client signed in as them.</summary>
    protected Task<HttpClient> CreateOrganizerClientAsync(
        string email,
        string password = OrganizerPassword) =>
        CreateOrganizerClientAsync(Factory, email, password);

    public static async Task<HttpClient> CreateOrganizerClientAsync(
        BeThereApiFactory factory,
        string email,
        string password = OrganizerPassword)
    {
        await CreateOrganizerAsync(factory, email, password);

        HttpClient client = factory.CreateClient();
        HttpResponseMessage response = await client.PostAsJsonAsync(
            "/bt/auth/sign-in",
            new { email, password });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        return client;
    }

    public static async Task CreateOrganizerAsync(
        BeThereApiFactory factory,
        string email,
        string password = OrganizerPassword)
    {
        using IServiceScope scope = factory.Services.CreateScope();
        var (user, errors) = await scope.ServiceProvider
            .GetRequiredService<OrganizerAccounts>()
            .CreateOrResetAsync(email, password);
        Assert.True(user != null, string.Join(" ", errors));
    }

    protected static object ValidMeet(string name = "Test Meet") => new
    {
        name,
        location = "Test Stadium",
        startDate = "2026-12-12",
        endDate = "2026-12-13",
        timeZoneId = "America/Denver"
    };

    /// <summary>
    /// Creates a meet as the main organizer. New meets start as drafts; most
    /// tests want one spectators can see, so it is published unless asked not to.
    /// </summary>
    protected async Task<Meet> CreateMeetAsync(string name = "Test Meet", bool publish = true)
    {
        HttpResponseMessage response =
            await Client.PostAsJsonAsync("/bt/meet", ValidMeet(name));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Meet meet = (await response.Content.ReadFromJsonAsync<Meet>())!;

        if (publish)
        {
            HttpResponseMessage published = await Client.PutAsJsonAsync(
                $"/bt/meet/{meet.Id}/published",
                new { isPublished = true });
            Assert.Equal(HttpStatusCode.OK, published.StatusCode);
            meet = (await published.Content.ReadFromJsonAsync<Meet>())!;
        }

        return meet;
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
        AnonymousClient.Dispose();
        Factory.Dispose();
        GC.SuppressFinalize(this);
    }
}
