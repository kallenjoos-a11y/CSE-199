using System.Net;
using System.Net.Http.Json;
using BeThere.Tests.Infrastructure;
using MeetCG.Services;
using MeetM.Models;

namespace BeThere.Tests;

public class MeetEndpointTests : ApiTestBase
{
    [Fact]
    public async Task CreateMeet_AssignsAServerGeneratedCode()
    {
        HttpResponseMessage response =
            await Client.PostAsJsonAsync("/bt/meet", ValidMeet("Fall Classic"));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Meet meet = (await response.Content.ReadFromJsonAsync<Meet>())!;
        Assert.Equal("Fall Classic", meet.Name);
        Assert.Matches("^[A-HJ-NP-Z2-9]{4}$", meet.MeetCode);
        Assert.Equal($"/bt/meet/{meet.Id}", response.Headers.Location?.AbsolutePath);
    }

    [Fact]
    public async Task CreateMeet_GivesEveryMeetAUniqueCode()
    {
        List<string> codes = new();
        for (int i = 0; i < 20; i++)
        {
            codes.Add((await CreateMeetAsync($"Meet {i}")).MeetCode);
        }

        Assert.Equal(codes.Count, codes.Distinct().Count());
    }

    [Fact]
    public async Task CreateMeet_IgnoresAnyClientSuppliedCode()
    {
        HttpResponseMessage response = await Client.PostAsJsonAsync("/bt/meet", new
        {
            name = "Sneaky Meet",
            location = "Test Stadium",
            startDate = "2026-12-12",
            endDate = "2026-12-12",
            timeZoneId = "America/Denver",
            meetCode = "ZZZZ"
        });

        Meet meet = (await response.Content.ReadFromJsonAsync<Meet>())!;
        Assert.NotEqual("ZZZZ", meet.MeetCode);
    }

    [Theory]
    [InlineData("", "Stadium", "2026-12-12", "2026-12-12", "America/Denver")]
    [InlineData("Meet", "", "2026-12-12", "2026-12-12", "America/Denver")]
    [InlineData("Meet", "Stadium", "2026-12-13", "2026-12-12", "America/Denver")]
    [InlineData("Meet", "Stadium", "2026-12-12", "2026-12-12", "Not/AZone")]
    [InlineData("Meet", "Stadium", "2026-12-12", "2026-12-12", "")]
    public async Task CreateMeet_RejectsInvalidInput(
        string name,
        string location,
        string startDate,
        string endDate,
        string timeZoneId)
    {
        HttpResponseMessage response = await Client.PostAsJsonAsync(
            "/bt/meet",
            new { name, location, startDate, endDate, timeZoneId });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task CreateMeet_RejectsMissingDates()
    {
        HttpResponseMessage response = await Client.PostAsJsonAsync("/bt/meet", new
        {
            name = "Meet",
            location = "Stadium",
            timeZoneId = "America/Denver"
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task GetMeetByCode_FindsTheMeet()
    {
        Meet created = await CreateMeetAsync();

        Meet? found = await Client.GetFromJsonAsync<Meet>(
            $"/bt/meet/code/{created.MeetCode}");

        Assert.Equal(created.Id, found!.Id);
    }

    [Fact]
    public async Task GetMeetByCode_IgnoresCaseAndSurroundingSpaces()
    {
        Meet created = await CreateMeetAsync();
        string messyCode = $"  {created.MeetCode.ToLowerInvariant()} ";

        HttpResponseMessage response = await Client.GetAsync(
            $"/bt/meet/code/{Uri.EscapeDataString(messyCode)}");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Meet found = (await response.Content.ReadFromJsonAsync<Meet>())!;
        Assert.Equal(created.Id, found.Id);
    }

    [Fact]
    public async Task GetMeetByCode_ReturnsNotFoundForUnknownCode()
    {
        await CreateMeetAsync();

        // "0" and "1" are never generated, so this code cannot exist.
        HttpResponseMessage response = await Client.GetAsync("/bt/meet/code/0000");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task GetMeetById_ReturnsNotFoundForUnknownId()
    {
        HttpResponseMessage response = await Client.GetAsync("/bt/meet/9999");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task UpdateMeet_ChangesDetailsButKeepsTheCode()
    {
        Meet created = await CreateMeetAsync();

        HttpResponseMessage response = await Client.PutAsJsonAsync(
            $"/bt/meet/{created.Id}",
            new
            {
                name = "Renamed Meet",
                location = "New Venue",
                startDate = "2026-12-20",
                endDate = "2026-12-21",
                timeZoneId = "America/Chicago"
            });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Meet updated = (await response.Content.ReadFromJsonAsync<Meet>())!;
        Assert.Equal("Renamed Meet", updated.Name);
        Assert.Equal("New Venue", updated.Location);
        Assert.Equal(created.MeetCode, updated.MeetCode);
    }

    [Fact]
    public async Task UpdateMeet_ReturnsNotFoundForUnknownId()
    {
        HttpResponseMessage response =
            await Client.PutAsJsonAsync("/bt/meet/9999", ValidMeet());

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task DeleteMeet_RemovesTheMeetAndItsEvents()
    {
        Meet created = await CreateMeetAsync();
        await CreateEventAsync(created.Id);

        HttpResponseMessage deleteResponse =
            await Client.DeleteAsync($"/bt/meet/{created.Id}");

        Assert.Equal(HttpStatusCode.NoContent, deleteResponse.StatusCode);
        Assert.Equal(
            HttpStatusCode.NotFound,
            (await Client.GetAsync($"/bt/meet/code/{created.MeetCode}")).StatusCode);
        Assert.Equal(
            HttpStatusCode.NotFound,
            (await Client.GetAsync($"/bt/meet/{created.Id}/events")).StatusCode);
    }

    [Fact]
    public async Task DeleteMeet_ReturnsNotFoundForUnknownId()
    {
        HttpResponseMessage response = await Client.DeleteAsync("/bt/meet/9999");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}

public class MeetCodeCollisionTests
{
    /// <summary>
    /// Returns a scripted sequence of codes so a collision can be forced.
    /// </summary>
    private sealed class ScriptedCodeGenerator(params string[] codes)
        : MeetCodeGenerator
    {
        private readonly Queue<string> _codes = new(codes);

        public int Calls { get; private set; }

        public override string Generate()
        {
            Calls++;
            return _codes.Dequeue();
        }
    }

    [Fact]
    public async Task CreateMeet_RegeneratesTheCodeWhenItIsAlreadyTaken()
    {
        ScriptedCodeGenerator generator = new("AAAA", "AAAA", "AAAA", "BBBB");
        using BeThereApiFactory factory = new() { CodeGenerator = generator };
        using HttpClient client = await ApiTestBase.CreateOrganizerClientAsync(
            factory, ApiTestBase.OrganizerEmail);
        object meet = new
        {
            name = "Meet",
            location = "Stadium",
            startDate = "2026-12-12",
            endDate = "2026-12-12",
            timeZoneId = "America/Denver"
        };

        Meet first = (await (await client.PostAsJsonAsync("/bt/meet", meet))
            .Content.ReadFromJsonAsync<Meet>())!;
        Meet second = (await (await client.PostAsJsonAsync("/bt/meet", meet))
            .Content.ReadFromJsonAsync<Meet>())!;

        Assert.Equal("AAAA", first.MeetCode);
        Assert.Equal("BBBB", second.MeetCode);
        Assert.Equal(4, generator.Calls);
    }
}
