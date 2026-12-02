using BeThere.Dtos;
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

    [HttpPost]
    public ActionResult<Event> CreateEvent(
        int meetId,
        [FromBody] CreateEventDto dto)
    {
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

    [HttpPut("{eventId:int}")]
    public ActionResult<Event> UpdateEvent(
        int meetId,
        int eventId,
        [FromBody] UpdateEventDto dto)
    {
        Event? updatedEvent = _eventService.UpdateEvent(meetId, eventId, dto);

        if (updatedEvent == null)
        {
            return NotFound();
        }

        return Ok(updatedEvent);
    }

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
}
