using System.Net;
using System.Net.Http.Json;
using BeThere.Tests.Infrastructure;
using MeetM.Models;

namespace BeThere.Tests;

public class RegistrationEndpointTests : ApiTestBase
{
    private Task<HttpResponseMessage> RegisterAsync(
        int meetId,
        int participantId,
        int eventId)
    {
        return Client.PostAsJsonAsync(
            $"/bt/meet/{meetId}/registrations",
            new { participantId, eventId });
    }

    [Fact]
    public async Task CreateRegistration_LinksAParticipantToAnEvent()
    {
        Meet meet = await CreateMeetAsync();
        Event eventItem = await CreateEventAsync(meet.Id);
        Participant participant = await CreateParticipantAsync(meet.Id);

        HttpResponseMessage response =
            await RegisterAsync(meet.Id, participant.Id, eventItem.Id);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Registration created =
            (await response.Content.ReadFromJsonAsync<Registration>())!;
        Assert.Equal(participant.Id, created.ParticipantId);
        Assert.Equal(eventItem.Id, created.EventId);

        HttpResponseMessage getResponse = await Client.GetAsync(
            $"/bt/meet/{meet.Id}/registrations/{created.Id}");
        Assert.Equal(HttpStatusCode.OK, getResponse.StatusCode);
    }

    [Fact]
    public async Task CreateRegistration_RejectsDuplicatesWithConflict()
    {
        Meet meet = await CreateMeetAsync();
        Event eventItem = await CreateEventAsync(meet.Id);
        Participant participant = await CreateParticipantAsync(meet.Id);
        await RegisterAsync(meet.Id, participant.Id, eventItem.Id);

        HttpResponseMessage response =
            await RegisterAsync(meet.Id, participant.Id, eventItem.Id);

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
    }

    [Fact]
    public async Task CreateRegistration_RejectsParticipantFromAnotherMeet()
    {
        Meet meet = await CreateMeetAsync();
        Meet otherMeet = await CreateMeetAsync("Other Meet");
        Event eventItem = await CreateEventAsync(meet.Id);
        Participant outsider = await CreateParticipantAsync(otherMeet.Id);

        HttpResponseMessage response =
            await RegisterAsync(meet.Id, outsider.Id, eventItem.Id);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task CreateRegistration_RejectsEventFromAnotherMeet()
    {
        Meet meet = await CreateMeetAsync();
        Meet otherMeet = await CreateMeetAsync("Other Meet");
        Event otherEvent = await CreateEventAsync(otherMeet.Id);
        Participant participant = await CreateParticipantAsync(meet.Id);

        HttpResponseMessage response =
            await RegisterAsync(meet.Id, participant.Id, otherEvent.Id);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task CreateRegistration_RejectsUnknownIds()
    {
        Meet meet = await CreateMeetAsync();

        HttpResponseMessage response = await RegisterAsync(meet.Id, 9999, 9999);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task GetRegistrations_ReturnsOnlyThisMeetsRegistrationsInOrder()
    {
        Meet meet = await CreateMeetAsync();
        Event secondEvent = await CreateEventAsync(meet.Id, "Later Event");
        Event firstEvent = await CreateEventAsync(meet.Id, "Earlier Event");
        Participant maya = await CreateParticipantAsync(meet.Id, "Maya");
        Participant theo = await CreateParticipantAsync(meet.Id, "Theo");
        await RegisterAsync(meet.Id, theo.Id, secondEvent.Id);
        await RegisterAsync(meet.Id, maya.Id, secondEvent.Id);
        await RegisterAsync(meet.Id, maya.Id, firstEvent.Id);

        Meet otherMeet = await CreateMeetAsync("Other Meet");
        Event otherEvent = await CreateEventAsync(otherMeet.Id);
        Participant otherParticipant = await CreateParticipantAsync(otherMeet.Id);
        await RegisterAsync(otherMeet.Id, otherParticipant.Id, otherEvent.Id);

        List<Registration>? registrations =
            await Client.GetFromJsonAsync<List<Registration>>(
                $"/bt/meet/{meet.Id}/registrations");

        // The API orders registrations by event ID, then participant ID.
        Assert.Equal(
            new[]
            {
                (secondEvent.Id, maya.Id),
                (secondEvent.Id, theo.Id),
                (firstEvent.Id, maya.Id)
            },
            registrations!.Select(r => (r.EventId, r.ParticipantId)));
    }

    [Fact]
    public async Task GetRegistrations_ReturnsNotFoundForUnknownMeet()
    {
        HttpResponseMessage response =
            await Client.GetAsync("/bt/meet/9999/registrations");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task GetRegistration_DoesNotReturnAnotherMeetsRegistration()
    {
        Meet meet = await CreateMeetAsync();
        Meet otherMeet = await CreateMeetAsync("Other Meet");
        Event otherEvent = await CreateEventAsync(otherMeet.Id);
        Participant otherParticipant = await CreateParticipantAsync(otherMeet.Id);
        Registration otherRegistration = (await (await RegisterAsync(
                otherMeet.Id, otherParticipant.Id, otherEvent.Id))
            .Content.ReadFromJsonAsync<Registration>())!;

        HttpResponseMessage response = await Client.GetAsync(
            $"/bt/meet/{meet.Id}/registrations/{otherRegistration.Id}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task DeleteRegistration_RemovesItAndAllowsRegisteringAgain()
    {
        Meet meet = await CreateMeetAsync();
        Event eventItem = await CreateEventAsync(meet.Id);
        Participant participant = await CreateParticipantAsync(meet.Id);
        Registration created = (await (await RegisterAsync(
                meet.Id, participant.Id, eventItem.Id))
            .Content.ReadFromJsonAsync<Registration>())!;

        HttpResponseMessage deleteResponse = await Client.DeleteAsync(
            $"/bt/meet/{meet.Id}/registrations/{created.Id}");

        Assert.Equal(HttpStatusCode.NoContent, deleteResponse.StatusCode);
        Assert.Equal(
            HttpStatusCode.Created,
            (await RegisterAsync(meet.Id, participant.Id, eventItem.Id)).StatusCode);
    }

    [Fact]
    public async Task DeletingAnEvent_RemovesItsRegistrations()
    {
        Meet meet = await CreateMeetAsync();
        Event eventItem = await CreateEventAsync(meet.Id);
        Participant participant = await CreateParticipantAsync(meet.Id);
        await RegisterAsync(meet.Id, participant.Id, eventItem.Id);

        await Client.DeleteAsync($"/bt/meet/{meet.Id}/events/{eventItem.Id}");

        List<Registration>? registrations =
            await Client.GetFromJsonAsync<List<Registration>>(
                $"/bt/meet/{meet.Id}/registrations");
        Assert.Empty(registrations!);
    }
}
