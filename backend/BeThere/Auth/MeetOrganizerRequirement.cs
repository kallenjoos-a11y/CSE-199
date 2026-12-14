using System.Security.Claims;
using MeetDb.Data;
using MeetM.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;

namespace BeThere.Auth;

/// <summary>
/// "The signed-in person organizes the meet in this address." Used on every
/// endpoint that changes a meet, its events, people, or entries.
/// </summary>
public class MeetOrganizerRequirement : IAuthorizationRequirement
{
    public const string PolicyName = "MeetOrganizer";
}

/// <summary>
/// Reads {meetId} from the address and checks the MeetOrganizers table.
/// A meet that does not exist passes, so the endpoint can answer 404 as usual.
/// </summary>
public class MeetOrganizerHandler : AuthorizationHandler<MeetOrganizerRequirement>
{
    private readonly MeetDbContext _context;

    public MeetOrganizerHandler(MeetDbContext context)
    {
        _context = context;
    }

    protected override async Task HandleRequirementAsync(
        AuthorizationHandlerContext context,
        MeetOrganizerRequirement requirement)
    {
        string? userId = context.User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (userId == null || context.Resource is not HttpContext httpContext)
        {
            return;
        }

        if (!int.TryParse(httpContext.GetRouteValue("meetId")?.ToString(), out int meetId))
        {
            return;
        }

        bool meetExists = await _context.Meets.AnyAsync(meet => meet.Id == meetId);
        bool isOrganizer = await _context.MeetOrganizers.AnyAsync(organizer =>
            organizer.MeetId == meetId && organizer.UserId == userId);

        if (!meetExists || isOrganizer)
        {
            context.Succeed(requirement);
        }
    }
}
