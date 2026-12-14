using BeThere.Auth;
using Microsoft.AspNetCore.Authorization;
using BeThere.Dtos;
using BeThere.Services.Push;
using BeThere.Sports;
using MeetM.Models;
using MeetS.Services;
using Microsoft.AspNetCore.Mvc;

namespace BeThere.Controllers;

[ApiController]
[Route("bt/meet/{meetId:int}/events")]
public class EventController : ControllerBase
{
    private readonly EventService _eventService;
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly TimeProvider _timeProvider;
    private readonly ILogger<EventController> _logger;

    public EventController(
        EventService eventService,
        IServiceScopeFactory scopeFactory,
        TimeProvider timeProvider,
        ILogger<EventController> logger)
    {
        _eventService = eventService;
        _scopeFactory = scopeFactory;
        _timeProvider = timeProvider;
        _logger = logger;
    }

    [HttpGet]
    public ActionResult<List<Event>> GetEvents(int meetId)
    {
        List<Event>? events = _eventService.GetEventsByMeet(meetId);

        if (events == null)
        {
            return NotFound();
        }

        return Ok(events);
    }

    [HttpGet("{eventId:int}")]
    public ActionResult<Event> GetEvent(int meetId, int eventId)
    {
        Event? eventItem = _eventService.GetEvent(meetId, eventId);

        if (eventItem == null)
        {
            return NotFound();
        }

        return Ok(eventItem);
    }

    [Authorize(Policy = MeetOrganizerRequirement.PolicyName)]
    [HttpPost]
    public ActionResult<Event> CreateEvent(
        int meetId,
        [FromBody] CreateEventDto dto)
    {
        ActionResult? detailsProblem = CheckDetails(meetId, dto);
        if (detailsProblem != null)
        {
            return detailsProblem;
        }

        Event? createdEvent = _eventService.CreateEvent(meetId, dto);

        if (createdEvent == null)
        {
            return NotFound();
        }

        return CreatedAtAction(
            nameof(GetEvent),
            new { meetId, eventId = createdEvent.Id },
            createdEvent);
    }

    [Authorize(Policy = MeetOrganizerRequirement.PolicyName)]
    [HttpPut("{eventId:int}")]
    public ActionResult<Event> UpdateEvent(
        int meetId,
        int eventId,
        [FromBody] UpdateEventDto dto)
    {
        ActionResult? detailsProblem = CheckDetails(meetId, dto);
        if (detailsProblem != null)
        {
            return detailsProblem;
        }

        Event? updatedEvent = _eventService.UpdateEvent(meetId, eventId, dto);

        if (updatedEvent == null)
        {
            return NotFound();
        }

        return Ok(updatedEvent);
    }

    [Authorize(Policy = MeetOrganizerRequirement.PolicyName)]
    [HttpDelete("{eventId:int}")]
    public IActionResult DeleteEvent(int meetId, int eventId)
    {
        bool deleted = _eventService.DeleteEvent(meetId, eventId);

        if (!deleted)
        {
            return NotFound();
        }

        return NoContent();
    }

    /// <summary>
    /// Meet-day controls: marks an event live, done or cancelled, or sets how
    /// late it is running. Followers get any alert this makes due (such as
    /// "Live now") straight away instead of at the next scheduler pass.
    /// Returns every event that changed.
    /// </summary>
    [Authorize(Policy = MeetOrganizerRequirement.PolicyName)]
    [HttpPut("{eventId:int}/status")]
    public async Task<ActionResult<List<Event>>> UpdateStatus(
        int meetId,
        int eventId,
        [FromBody] UpdateEventStatusDto dto,
        CancellationToken cancellationToken)
    {
        if (!EventStatuses.All.Contains(dto.Status))
        {
            ModelState.AddModelError(
                nameof(UpdateEventStatusDto.Status),
                $"Status must be one of: {string.Join(", ", EventStatuses.All)}.");
            return ValidationProblem(ModelState);
        }

        DateTimeOffset now = _timeProvider.GetUtcNow();
        List<Event>? changed = _eventService.UpdateStatus(meetId, eventId, dto, now);

        if (changed == null)
        {
            return NotFound();
        }

        try
        {
            // A separate scope keeps the alert pass's loaded meets and
            // subscriptions out of the events returned below.
            using IServiceScope scope = _scopeFactory.CreateScope();
            await scope.ServiceProvider
                .GetRequiredService<PushAlertService>()
                .SendDueAlertsAsync(now, cancellationToken, meetId);
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            // The change is saved; the scheduler retries the alerts shortly.
            _logger.LogError(exception, "Immediate push alerts failed for meet {MeetId}.", meetId);
        }

        return Ok(changed);
    }

    /// <summary>
    /// Checks dto.Details against the meet's sport template and replaces them
    /// with the cleaned copy. Returns a 404 or 400 result when saving should
    /// stop, or null when the details are fine.
    /// </summary>
    private ActionResult? CheckDetails(int meetId, CreateEventDto dto)
    {
        string? sport = _eventService.GetMeetSport(meetId);
        if (sport == null)
        {
            return NotFound();
        }

        (dto.Details, List<string> errors) = SportTemplates.Validate(
            sport,
            DetailLevel.Event,
            dto.Details);

        if (errors.Count == 0)
        {
            return null;
        }

        foreach (string error in errors)
        {
            ModelState.AddModelError(nameof(CreateEventDto.Details), error);
        }

        return ValidationProblem(ModelState);
    }
}
