using Microsoft.AspNetCore.Identity;

namespace MeetM.Models;

/// <summary>
/// Links an organizer account to a meet they run. Only organizers of a meet
/// can change it; spectators never sign in.
/// </summary>
public class MeetOrganizer
{
    public const string OwnerRole = "owner";

    public int Id { get; set; }

    public int MeetId { get; set; }

    /// <summary>The organizer's account id (from ASP.NET Core Identity).</summary>
    public string UserId { get; set; } = string.Empty;

    /// <summary>"owner" for now. A later "helper" role could only change event status.</summary>
    public string Role { get; set; } = OwnerRole;

    public DateTimeOffset CreatedAt { get; set; }

    public Meet Meet { get; set; } = null!;

    public IdentityUser User { get; set; } = null!;
}
