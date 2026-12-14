using BeThere.Auth;
using Microsoft.AspNetCore.Authorization;
using BeThere.Dtos;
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

    public EventController(EventService eventService)
    {
        _eventService = eventService;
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
