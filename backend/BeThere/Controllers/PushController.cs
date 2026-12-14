using BeThere.Dtos;
using BeThere.Services.Push;
using MeetDb.Data;
using MeetM.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace BeThere.Controllers;

/// <summary>
/// Lets a browser sign up for push alerts about the people it follows in one
/// meet. There are no accounts, so the browser's push endpoint is its identity.
/// </summary>
[ApiController]
[Route("bt/push")]
public class PushController : ControllerBase
{
    private readonly MeetDbContext _context;
    private readonly PushOptions _options;
    private readonly TimeProvider _timeProvider;
    private readonly ILogger<PushController> _logger;

    public PushController(
        MeetDbContext context,
        IOptions<PushOptions> options,
        TimeProvider timeProvider,
        ILogger<PushController> logger)
    {
        _context = context;
        _options = options.Value;
        _timeProvider = timeProvider;
        _logger = logger;
    }

    /// <summary>The VAPID public key browsers need to subscribe; 404 when push is off.</summary>
    [HttpGet("public-key")]
    public ActionResult<object> GetPublicKey()
    {
        return _options.IsConfigured
            ? Ok(new { publicKey = _options.PublicKey })
            : NotFound();
    }

    /// <summary>Creates or updates this browser's subscription and follow list for a meet.</summary>
    [HttpPut("subscriptions")]
    public async Task<IActionResult> SaveSubscription(
        [FromBody] SavePushSubscriptionDto dto)
    {
        if (!IsValidEndpoint(dto.Endpoint))
        {
            return BadRequest("Endpoint must be an https address.");
        }

        Meet? meet = await FindMeetAsync(dto.MeetCode);
        if (meet == null) return NotFound();

        // Only keep IDs of people who are actually in this meet.
        List<int> requestedIds = dto.ParticipantIds.Distinct().ToList();
        List<int> participantIds = await _context.Participants
            .Where(participant =>
                participant.MeetId == meet.Id &&
                requestedIds.Contains(participant.Id))
            .Select(participant => participant.Id)
            .OrderBy(id => id)
            .ToListAsync();

        DateTimeOffset now = _timeProvider.GetUtcNow();
        PushSubscription? subscription = await _context.PushSubscriptions
            .SingleOrDefaultAsync(existing =>
                existing.MeetId == meet.Id && existing.Endpoint == dto.Endpoint);

        if (subscription == null)
        {
            subscription = new PushSubscription
            {
                MeetId = meet.Id,
                Endpoint = dto.Endpoint,
                CreatedAt = now,
            };
            _context.PushSubscriptions.Add(subscription);
        }

        subscription.P256dh = dto.Keys.P256dh;
        subscription.Auth = dto.Keys.Auth;
        subscription.FollowedParticipantIds = string.Join(',', participantIds);
        subscription.UpdatedAt = now;

        await _context.SaveChangesAsync();

        // Only the push service's host is logged; the full address is private.
        _logger.LogInformation(
            "Saved push subscription for meet {MeetCode} ({Count} followed) via {Host}",
            meet.MeetCode,
            participantIds.Count,
            new Uri(dto.Endpoint).Host);

        return Ok(new { meetCode = meet.MeetCode, participantIds });
    }

    /// <summary>Stops push alerts for a meet on this browser.</summary>
    [HttpPost("subscriptions/remove")]
    public async Task<IActionResult> RemoveSubscription(
        [FromBody] RemovePushSubscriptionDto dto)
    {
        Meet? meet = await FindMeetAsync(dto.MeetCode);
        if (meet == null) return NoContent();

        PushSubscription? subscription = await _context.PushSubscriptions
            .SingleOrDefaultAsync(existing =>
                existing.MeetId == meet.Id && existing.Endpoint == dto.Endpoint);

        if (subscription != null)
        {
            _context.PushSubscriptions.Remove(subscription);
            await _context.SaveChangesAsync();
        }

        return NoContent();
    }

    private Task<Meet?> FindMeetAsync(string meetCode)
    {
        // Spectators can only get alerts for published meets.
        string code = meetCode.Trim().ToUpperInvariant();
        return _context.Meets.SingleOrDefaultAsync(meet =>
            meet.MeetCode == code && meet.IsPublished);
    }

    private static bool IsValidEndpoint(string endpoint) =>
        Uri.TryCreate(endpoint, UriKind.Absolute, out Uri? uri) &&
        uri.Scheme == Uri.UriSchemeHttps;
}
