using System.ComponentModel.DataAnnotations;

namespace BeThere.Dtos;

/// <summary>The keys object from the browser's PushSubscription.toJSON().</summary>
public class PushSubscriptionKeysDto
{
    [Required]
    [StringLength(200)]
    public string P256dh { get; set; } = string.Empty;

    [Required]
    [StringLength(100)]
    public string Auth { get; set; } = string.Empty;
}

/// <summary>Saves (or updates) one browser's push subscription for one meet.</summary>
public class SavePushSubscriptionDto
{
    [Required]
    [StringLength(10)]
    public string MeetCode { get; set; } = string.Empty;

    [Required]
    [StringLength(1000)]
    public string Endpoint { get; set; } = string.Empty;

    [Required]
    public PushSubscriptionKeysDto Keys { get; set; } = new();

    public List<int> ParticipantIds { get; set; } = new();
}

/// <summary>Stops push alerts for one meet on one browser.</summary>
public class RemovePushSubscriptionDto
{
    [Required]
    [StringLength(10)]
    public string MeetCode { get; set; } = string.Empty;

    [Required]
    [StringLength(1000)]
    public string Endpoint { get; set; } = string.Empty;
}
