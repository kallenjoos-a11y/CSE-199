using System.Net;
using System.Net.Http.Json;
using BeThere.Tests.Infrastructure;
using MeetM.Models;

namespace BeThere.Tests;

public class EventEndpointTests : ApiTestBase
{
    [Fact]
    public async Task CreateEvent_SavesTheEventAndTrimsText()
    {
        Meet meet = await CreateMeetAsync();

        HttpResponseMessage response = await Client.PostAsJsonAsync(
            $"/bt/meet/{meet.Id}/events",
            new
            {
                name = "  Long Jump  ",
                startTime = "2026-12-12T10:00:00-07:00",
                endTime = "2026-12-12T10:45:00-07:00",
                location = " Field A "
            });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Event created = (await response.Content.ReadFromJsonAsync<Event>())!;
        Assert.Equal("Long Jump", created.Name);
        Assert.Equal("Field A", created.Location);
        Assert.Equal(meet.Id, created.MeetId);

        Event? fetched = await Client.GetFromJsonAsync<Event>(
            $"/bt/meet/{meet.Id}/events/{created.Id}");
        Assert.Equal("Long Jump", fetched!.Name);
    }

    [Fact]
    public async Task CreateEvent_AllowsAMissingEndTime()
    {
        Meet meet = await CreateMeetAsync();

        Event created = await CreateEventAsync(meet.Id, endTime: null);

        Assert.Null(created.EndTime);
    }

    [Fact]
    public async Task GetEvents_ReturnsOnlyThisMeetsEventsSortedByStartTime()
    {
        Meet meet = await CreateMeetAsync();
        Meet otherMeet = await CreateMeetAsync("Other Meet");
        await CreateEventAsync(meet.Id, "Late", "2026-12-12T15:00:00-07:00", null);
        await CreateEventAsync(meet.Id, "Early", "2026-12-12T08:00:00-07:00", null);
        await CreateEventAsync(meet.Id, "Middle", "2026-12-12T11:00:00-07:00", null);
        await CreateEventAsync(otherMeet.Id, "Elsewhere");

        List<Event>? events = await Client.GetFromJsonAsync<List<Event>>(
            $"/bt/meet/{meet.Id}/events");

        Assert.Equal(
            new[] { "Early", "Middle", "Late" },
            events!.Select(eventItem => eventItem.Name));
    }

    [Fact]
    public async Task GetEvents_ReturnsEmptyListForMeetWithoutEvents()
    {
        Meet meet = await CreateMeetAsync();

        List<Event>? events = await Client.GetFromJsonAsync<List<Event>>(
            $"/bt/meet/{meet.Id}/events");

        Assert.Empty(events!);
    }

    [Fact]
    public async Task GetEvents_ReturnsNotFoundForUnknownMeet()
    {
        HttpResponseMessage response = await Client.GetAsync("/bt/meet/9999/events");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task GetEvent_DoesNotReturnAnotherMeetsEvent()
    {
        Meet meet = await CreateMeetAsync();
        Meet otherMeet = await CreateMeetAsync("Other Meet");
        Event otherEvent = await CreateEventAsync(otherMeet.Id);

        HttpResponseMessage response = await Client.GetAsync(
            $"/bt/meet/{meet.Id}/events/{otherEvent.Id}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task CreateEvent_ReturnsNotFoundForUnknownMeet()
    {
        HttpResponseMessage response = await Client.PostAsJsonAsync(
            "/bt/meet/9999/events",
            new
            {
                name = "100m Dash",
                startTime = "2026-12-12T09:00:00-07:00",
                location = "Main Track"
            });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Theory]
    [InlineData("", "2026-12-12T09:00:00-07:00", null, "Main Track")]
    [InlineData("100m Dash", null, null, "Main Track")]
    [InlineData("100m Dash", "2026-12-12T09:00:00-07:00", null, "")]
    [InlineData("100m Dash", "2026-12-12T09:00:00-07:00", "2026-12-12T09:00:00-07:00", "Main Track")]
    [InlineData("100m Dash", "2026-12-12T09:00:00-07:00", "2026-12-12T08:00:00-07:00", "Main Track")]
    public async Task CreateEvent_RejectsInvalidInput(
        string name,
        string? startTime,
        string? endTime,
        string location)
    {
        Meet meet = await CreateMeetAsync();

        HttpResponseMessage response = await Client.PostAsJsonAsync(
            $"/bt/meet/{meet.Id}/events",
            new { name, startTime, endTime, location });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task UpdateEvent_ChangesTheEvent()
    {
        Meet meet = await CreateMeetAsync();
        Event created = await CreateEventAsync(meet.Id);

        HttpResponseMessage response = await Client.PutAsJsonAsync(
            $"/bt/meet/{meet.Id}/events/{created.Id}",
            new
            {
                name = "200m Dash",
                startTime = "2026-12-12T13:00:00-07:00",
                endTime = "2026-12-12T13:30:00-07:00",
                location = "Main Track"
            });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Event updated = (await response.Content.ReadFromJsonAsync<Event>())!;
        Assert.Equal("200m Dash", updated.Name);
        Assert.Equal(
            DateTimeOffset.Parse("2026-12-12T13:00:00-07:00"),
            updated.StartTime);
    }

    [Fact]
    public async Task UpdateEvent_CannotChangeAnotherMeetsEvent()
    {
        Meet meet = await CreateMeetAsync();
        Meet otherMeet = await CreateMeetAsync("Other Meet");
        Event otherEvent = await CreateEventAsync(otherMeet.Id);

        HttpResponseMessage response = await Client.PutAsJsonAsync(
            $"/bt/meet/{meet.Id}/events/{otherEvent.Id}",
            new
            {
                name = "Hijacked",
                startTime = "2026-12-12T13:00:00-07:00",
                location = "Main Track"
            });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task DeleteEvent_RemovesTheEvent()
    {
        Meet meet = await CreateMeetAsync();
        Event created = await CreateEventAsync(meet.Id);

        HttpResponseMessage response = await Client.DeleteAsync(
            $"/bt/meet/{meet.Id}/events/{created.Id}");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(
            HttpStatusCode.NotFound,
            (await Client.GetAsync($"/bt/meet/{meet.Id}/events/{created.Id}")).StatusCode);
    }

    [Fact]
    public async Task DeleteEvent_ReturnsNotFoundForUnknownEvent()
    {
        Meet meet = await CreateMeetAsync();

        HttpResponseMessage response =
            await Client.DeleteAsync($"/bt/meet/{meet.Id}/events/9999");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}
