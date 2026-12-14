using System.Security.Claims;
using MeetDb.Data;
using MeetM.Models;
using Microsoft.EntityFrameworkCore;

namespace BeThere.Auth;

/// <summary>
/// Who may see a meet: everyone when it is published, only its organizers
/// while it is a draft.
/// </summary>
public class MeetAccess
{
    private readonly MeetDbContext _context;

    public MeetAccess(MeetDbContext context)
    {
        _context = context;
    }

    public bool IsOrganizer(int meetId, ClaimsPrincipal user)
    {
        string? userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
        return userId != null && _context.MeetOrganizers.Any(organizer =>
            organizer.MeetId == meetId && organizer.UserId == userId);
    }

    public bool CanView(Meet meet, ClaimsPrincipal user) =>
        meet.IsPublished || IsOrganizer(meet.Id, user);

    /// <summary>False only for a draft meet the person does not organize. A missing meet is left to the endpoint's own 404.</summary>
    public async Task<bool> CanViewAsync(int meetId, ClaimsPrincipal user)
    {
        bool? isPublished = await _context.Meets
            .Where(meet => meet.Id == meetId)
            .Select(meet => (bool?)meet.IsPublished)
            .SingleOrDefaultAsync();

        return isPublished != false || IsOrganizer(meetId, user);
    }
}
