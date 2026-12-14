using MeetDb.Data;
using MeetM.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace BeThere.Auth;

/// <summary>
/// Creates organizer accounts. There is no public sign-up: accounts are made
/// with `--add-organizer` on the server (or by the Development seeder).
/// </summary>
public class OrganizerAccounts
{
    private readonly UserManager<IdentityUser> _userManager;
    private readonly MeetDbContext _context;
    private readonly TimeProvider _clock;

    public OrganizerAccounts(
        UserManager<IdentityUser> userManager,
        MeetDbContext context,
        TimeProvider clock)
    {
        _userManager = userManager;
        _context = context;
        _clock = clock;
    }

    /// <summary>
    /// Creates the account, or sets a new password when it already exists.
    /// Returns the account, or the reasons Identity refused (such as a short password).
    /// </summary>
    public async Task<(IdentityUser? User, IReadOnlyList<string> Errors)> CreateOrResetAsync(
        string email,
        string password)
    {
        email = email.Trim();
        IdentityUser? user = await _userManager.FindByEmailAsync(email);
        IdentityResult result;

        if (user == null)
        {
            user = new IdentityUser { UserName = email, Email = email, EmailConfirmed = true };
            result = await _userManager.CreateAsync(user, password);
        }
        else
        {
            string token = await _userManager.GeneratePasswordResetTokenAsync(user);
            result = await _userManager.ResetPasswordAsync(user, token, password);
            if (result.Succeeded)
            {
                await _userManager.SetLockoutEndDateAsync(user, null);
                await _userManager.ResetAccessFailedCountAsync(user);
            }
        }

        return result.Succeeded
            ? (user, Array.Empty<string>())
            : (null, result.Errors.Select(error => error.Description).ToList());
    }

    /// <summary>Returns the account, creating it only when it does not exist yet.</summary>
    public async Task<(IdentityUser? User, IReadOnlyList<string> Errors)> FindOrCreateAsync(
        string email,
        string password)
    {
        IdentityUser? existing = await _userManager.FindByEmailAsync(email.Trim());
        return existing != null
            ? (existing, Array.Empty<string>())
            : await CreateOrResetAsync(email, password);
    }

    /// <summary>
    /// Makes the person the owner of every meet that has no organizer yet,
    /// such as meets made before accounts existed. Returns how many.
    /// </summary>
    public async Task<int> ClaimUnownedMeetsAsync(IdentityUser user)
    {
        List<int> unownedMeetIds = await _context.Meets
            .Where(meet => !_context.MeetOrganizers.Any(organizer => organizer.MeetId == meet.Id))
            .Select(meet => meet.Id)
            .ToListAsync();

        foreach (int meetId in unownedMeetIds)
        {
            AddOwner(meetId, user.Id);
        }

        await _context.SaveChangesAsync();
        return unownedMeetIds.Count;
    }

    /// <summary>Links the person to the meet as its owner (saved by the caller).</summary>
    public void AddOwner(int meetId, string userId)
    {
        _context.MeetOrganizers.Add(new MeetOrganizer
        {
            MeetId = meetId,
            UserId = userId,
            Role = MeetOrganizer.OwnerRole,
            CreatedAt = _clock.GetUtcNow()
        });
    }
}
