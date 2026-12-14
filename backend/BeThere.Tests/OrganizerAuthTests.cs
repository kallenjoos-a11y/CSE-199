using System.Net;
using System.Net.Http.Json;
using BeThere.Auth;
using BeThere.Tests.Infrastructure;
using MeetDb.Data;
using MeetM.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.DependencyInjection;

namespace BeThere.Tests;

public class OrganizerAuthTests : ApiTestBase
{
    private record OrganizerResponse(string Email);

    [Fact]
    public async Task SignIn_WithTheRightPassword_RemembersTheOrganizer()
    {
        HttpResponseMessage me = await Client.GetAsync("/bt/auth/me");

        Assert.Equal(HttpStatusCode.OK, me.StatusCode);
        OrganizerResponse body = (await me.Content.ReadFromJsonAsync<OrganizerResponse>())!;
        Assert.Equal(OrganizerEmail, body.Email);
    }

    [Fact]
    public async Task SignIn_IgnoresEmailCaseAndSpaces()
    {
        HttpResponseMessage response = await AnonymousClient.PostAsJsonAsync(
            "/bt/auth/sign-in",
            new { email = "  ORGANIZER@test.example ", password = OrganizerPassword });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Theory]
    [InlineData(OrganizerEmail, "wrong-password-123")]
    [InlineData("nobody@test.example", OrganizerPassword)]
    public async Task SignIn_WithWrongDetails_IsRefusedTheSameWay(string email, string password)
    {
        HttpResponseMessage response = await AnonymousClient.PostAsJsonAsync(
            "/bt/auth/sign-in",
            new { email, password });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized,
            (await AnonymousClient.GetAsync("/bt/auth/me")).StatusCode);
    }

    [Fact]
    public async Task SignIn_LocksTheAccountAfterFiveWrongPasswords()
    {
        for (int attempt = 0; attempt < 5; attempt++)
        {
            await AnonymousClient.PostAsJsonAsync(
                "/bt/auth/sign-in",
                new { email = OrganizerEmail, password = "wrong-password-123" });
        }

        HttpResponseMessage response = await AnonymousClient.PostAsJsonAsync(
            "/bt/auth/sign-in",
            new { email = OrganizerEmail, password = OrganizerPassword });

        Assert.Equal(HttpStatusCode.TooManyRequests, response.StatusCode);
    }

    [Fact]
    public async Task SignOut_ForgetsTheOrganizer()
    {
        HttpResponseMessage response = await Client.PostAsync("/bt/auth/sign-out", null);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized,
            (await Client.GetAsync("/bt/auth/me")).StatusCode);
    }

    [Fact]
    public async Task ThereIsNoPublicSignUp()
    {
        HttpResponseMessage response = await AnonymousClient.PostAsJsonAsync(
            "/bt/auth/register",
            new { email = "new@test.example", password = OrganizerPassword });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Accounts_NeedPasswordsOfTenOrMoreCharacters()
    {
        using IServiceScope scope = Factory.Services.CreateScope();
        var (user, errors) = await scope.ServiceProvider
            .GetRequiredService<OrganizerAccounts>()
            .CreateOrResetAsync("short@test.example", "short");

        Assert.Null(user);
        Assert.NotEmpty(errors);
    }

    [Fact]
    public async Task SpectatorReads_StayOpenWithoutSigningIn()
    {
        Meet meet = await CreateMeetAsync();
        await CreateEventAsync(meet.Id);

        Assert.Equal(HttpStatusCode.OK,
            (await AnonymousClient.GetAsync($"/bt/meet/code/{meet.MeetCode}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK,
            (await AnonymousClient.GetAsync($"/bt/meet/{meet.Id}/events")).StatusCode);
        Assert.Equal(HttpStatusCode.OK,
            (await AnonymousClient.GetAsync($"/bt/meet/{meet.Id}/participants")).StatusCode);
        Assert.Equal(HttpStatusCode.OK,
            (await AnonymousClient.GetAsync($"/bt/meet/{meet.Id}/registrations")).StatusCode);
    }

    public static TheoryData<string, string> ChangesToAMeet => new()
    {
        { "PUT", "/bt/meet/{meet}" },
        { "DELETE", "/bt/meet/{meet}" },
        { "PUT", "/bt/meet/{meet}/published" },
        { "POST", "/bt/meet/{meet}/events" },
        { "PUT", "/bt/meet/{meet}/events/{event}" },
        { "DELETE", "/bt/meet/{meet}/events/{event}" },
        { "POST", "/bt/meet/{meet}/participants" },
        { "PUT", "/bt/meet/{meet}/participants/{participant}" },
        { "DELETE", "/bt/meet/{meet}/participants/{participant}" },
        { "POST", "/bt/meet/{meet}/registrations" },
        { "PUT", "/bt/meet/{meet}/registrations/{registration}" },
        { "DELETE", "/bt/meet/{meet}/registrations/{registration}" },
    };

    [Theory]
    [MemberData(nameof(ChangesToAMeet))]
    public async Task Changes_NeedSigningIn(string method, string path)
    {
        HttpRequestMessage request = await BuildChangeAsync(method, path);

        HttpResponseMessage response = await AnonymousClient.SendAsync(request);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Theory]
    [MemberData(nameof(ChangesToAMeet))]
    public async Task Changes_ByAnOrganizerOfAnotherMeet_AreForbidden(string method, string path)
    {
        HttpRequestMessage request = await BuildChangeAsync(method, path);
        using HttpClient otherOrganizer = await CreateOrganizerClientAsync("other@test.example");

        HttpResponseMessage response = await otherOrganizer.SendAsync(request);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task CreateMeet_NeedsSigningIn()
    {
        HttpResponseMessage response =
            await AnonymousClient.PostAsJsonAsync("/bt/meet", ValidMeet());

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task MyMeets_ListsOnlyTheMeetsThisOrganizerRuns()
    {
        Meet mine = await CreateMeetAsync("Mine");
        using HttpClient otherOrganizer = await CreateOrganizerClientAsync("other@test.example");
        await otherOrganizer.PostAsJsonAsync("/bt/meet", ValidMeet("Theirs"));

        List<Meet> meets = (await Client.GetFromJsonAsync<List<Meet>>("/bt/meet"))!;

        Assert.Equal(new[] { mine.Id }, meets.Select(meet => meet.Id));
        Assert.Equal(HttpStatusCode.Unauthorized,
            (await AnonymousClient.GetAsync("/bt/meet")).StatusCode);
    }

    [Fact]
    public async Task ClaimUnownedMeets_GivesOldMeetsAnOwner()
    {
        Meet owned = await CreateMeetAsync("Owned");
        int unownedId;

        using (IServiceScope scope = Factory.Services.CreateScope())
        {
            MeetDbContext context = scope.ServiceProvider.GetRequiredService<MeetDbContext>();
            Meet unowned = new()
            {
                Name = "From before accounts",
                Location = "Old Stadium",
                StartDate = new DateOnly(2026, 11, 1),
                EndDate = new DateOnly(2026, 11, 1),
                TimeZoneId = "America/Denver",
                MeetCode = "OLD2"
            };
            context.Meets.Add(unowned);
            await context.SaveChangesAsync();
            unownedId = unowned.Id;
        }

        using (IServiceScope scope = Factory.Services.CreateScope())
        {
            await CreateOrganizerAsync(Factory, "laptop@test.example");
            UserManager<IdentityUser> users =
                scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser>>();
            IdentityUser user = (await users.FindByEmailAsync("laptop@test.example"))!;

            int claimed = await scope.ServiceProvider
                .GetRequiredService<OrganizerAccounts>()
                .ClaimUnownedMeetsAsync(user);

            Assert.Equal(1, claimed);
        }

        using HttpClient laptop = await CreateOrganizerClientAsync("laptop@test.example");
        List<Meet> meets = (await laptop.GetFromJsonAsync<List<Meet>>("/bt/meet"))!;
        Assert.Equal(new[] { unownedId }, meets.Select(meet => meet.Id));
        Assert.DoesNotContain(owned.Id, meets.Select(meet => meet.Id));
    }

    // Builds a valid request for one change, on a meet the main organizer owns.
    private async Task<HttpRequestMessage> BuildChangeAsync(string method, string path)
    {
        Meet meet = await CreateMeetAsync();
        Event eventItem = await CreateEventAsync(meet.Id);
        Participant participant = await CreateParticipantAsync(meet.Id);
        HttpResponseMessage registrationResponse = await Client.PostAsJsonAsync(
            $"/bt/meet/{meet.Id}/registrations",
            new { participantId = participant.Id, eventId = eventItem.Id });
        Registration registration =
            (await registrationResponse.Content.ReadFromJsonAsync<Registration>())!;

        string url = path
            .Replace("{meet}", meet.Id.ToString())
            .Replace("{event}", eventItem.Id.ToString())
            .Replace("{participant}", participant.Id.ToString())
            .Replace("{registration}", registration.Id.ToString());

        object body = path switch
        {
            _ when path.EndsWith("/events") || path.Contains("/events/") => new
            {
                name = "Long Jump",
                startTime = "2026-12-12T10:00:00-07:00",
                location = "Pit A"
            },
            _ when path.Contains("/participants") => new { name = "Sam Rivera", team = "Aurora TC" },
            _ when path.Contains("/registrations") => new
            {
                participantId = participant.Id,
                eventId = eventItem.Id
            },
            _ => ValidMeet("Renamed")
        };

        HttpRequestMessage request = new(new HttpMethod(method), url);
        if (method != "DELETE")
        {
            request.Content = JsonContent.Create(body);
        }

        return request;
    }
}
