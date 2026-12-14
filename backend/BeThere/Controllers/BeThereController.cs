using System.Security.Claims;
using BeThere.Auth;
using Microsoft.AspNetCore.Authorization;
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
    private readonly OrganizerAccounts _organizerAccounts;
    private readonly MeetAccess _meetAccess;

    public BeThereController(
        MeetService meetService,
        OrganizerAccounts organizerAccounts,
        MeetAccess meetAccess)
    {
        _meetService = meetService;
        _organizerAccounts = organizerAccounts;
        _meetAccess = meetAccess;
    }

    /// <summary>The meets the signed-in organizer runs, soonest first.</summary>
    [Authorize]
    [HttpGet]
    public List<Meet> GetMyMeets()
    {
        return _meetService.GetMeetsForOrganizer(CurrentUserId());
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

        // A draft looks exactly like an unknown code to spectators.
        if (meet == null || !_meetAccess.CanView(meet, User))
        {
            return NotFound();
        }

        return Ok(meet);
    }

    /// <summary>Any signed-in organizer can create a meet and becomes its owner.</summary>
    [Authorize]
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
    _organizerAccounts.AddOwner(createdMeet.Id, CurrentUserId());
    _meetService.SaveChanges();

    return CreatedAtAction(
        nameof(GetMeetById),
        new { meetId = createdMeet.Id },
        createdMeet);
    }

    [Authorize(Policy = MeetOrganizerRequirement.PolicyName)]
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

    /// <summary>Publishes the meet for spectators, or takes it back to a draft.</summary>
    [Authorize(Policy = MeetOrganizerRequirement.PolicyName)]
    [HttpPut("{meetId}/published")]
    public ActionResult<Meet> SetPublished(int meetId, [FromBody] SetPublishedDto dto)
    {
        Meet? meet = _meetService.SetPublished(meetId, dto.IsPublished);
        return meet == null ? NotFound() : Ok(meet);
    }

    [Authorize(Policy = MeetOrganizerRequirement.PolicyName)]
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

    private string CurrentUserId() =>
        User.FindFirstValue(ClaimTypes.NameIdentifier)!;
}
