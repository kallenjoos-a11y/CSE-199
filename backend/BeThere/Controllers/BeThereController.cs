using Microsoft.AspNetCore.Mvc;
using MeetM.Models;
using MeetS.Services;
using BeThere.Dtos;

namespace BeThere.Controllers;

[ApiController]
[Route("bt/meet")]

public class BeThereController : ControllerBase
{
    private readonly MeetService _meetService;
    public BeThereController(MeetService meetService)
    {
        _meetService = meetService;
    }

    [HttpGet]
    public List<Meet> GetMeets()
    {
        return _meetService.GetMeets();
    }

    [HttpGet("{meetId}")]
    public ActionResult<Meet> GetMeetById(int meetId)
    {
        Meet? meet = _meetService.GetMeetById(meetId);
        if (meet == null)
        {
            return NotFound();
        }

        return meet;
    }

    [HttpGet("code/{meetCode}")]
    public ActionResult<Meet> GetMeetByCode(string meetCode)
    {
        Meet? meet = _meetService.GetMeetByCode(meetCode);

        if (meet == null)
        {
            return NotFound();
        }

        return Ok(meet);
    }

    [HttpPost]
    public ActionResult<Meet> CreateMeet([FromBody] CreateMeetDto dto)
    {
        Meet meet = new Meet
    {
        Name = dto.Name,
        Location = dto.Location,
        StartDate = dto.StartDate,
        EndDate = dto.EndDate,
        TimeZoneId = dto.TimeZoneId,
        Sport = dto.SportOrDefault
    };

    var createdMeet = _meetService.CreateMeet(meet);

    return CreatedAtAction(
        nameof(GetMeetById),
        new { meetId = createdMeet.Id },
        createdMeet);
    }

    [HttpPut("{meetId}")]
    public ActionResult<Meet> UpdateMeet(int meetId, [FromBody] UpdateMeetDto dto)
    {
        Meet meet = new Meet
        {
            Name = dto.Name,
            Location = dto.Location,
            StartDate = dto.StartDate,
            EndDate = dto.EndDate,
            TimeZoneId = dto.TimeZoneId,
            Sport = dto.SportOrDefault
        };

        Meet? existingMeet = _meetService.GetMeetById(meetId);
        if (existingMeet == null)
        {
            return NotFound();
        }

        // Details were checked against the old sport's template, so switching
        // sports while any are saved would leave fields the new sport lacks.
        if (existingMeet.Sport != meet.Sport && _meetService.MeetHasDetails(meetId))
        {
            ModelState.AddModelError(
                nameof(UpdateMeetDto.Sport),
                "Clear the heat, lane, and other details on this meet's events " +
                "and registrations before changing its sport.");
            return ValidationProblem(ModelState);
        }

        Meet? updatedMeet = _meetService.UpdateMeet(meetId, meet);
        if (updatedMeet == null)
        {
            return NotFound();
        }

        return Ok(updatedMeet);
    }

    [HttpDelete("{meetId}")]
    public IActionResult DeleteMeet(int meetId)
    {
        bool deleted = _meetService.DeleteMeet(meetId);
        if (!deleted)
    {
            return NotFound();
        }
        
        return NoContent();
    }
}