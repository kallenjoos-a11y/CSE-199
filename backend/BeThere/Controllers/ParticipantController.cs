using BeThere.Auth;
using Microsoft.AspNetCore.Authorization;
using BeThere.Dtos;
using MeetM.Models;
using MeetS.Services;
using Microsoft.AspNetCore.Mvc;

namespace BeThere.Controllers;

[ApiController]
[Route("bt/meet/{meetId:int}/participants")]
public class ParticipantController : ControllerBase
{
    private readonly ParticipantService _participantService;

    public ParticipantController(ParticipantService participantService)
    {
        _participantService = participantService;
    }

    [HttpGet]
    public ActionResult<List<Participant>> GetParticipants(int meetId)
    {
        List<Participant>? participants =
            _participantService.GetParticipantsByMeet(meetId);

        return participants == null ? NotFound() : Ok(participants);
    }

    [HttpGet("{participantId:int}")]
    public ActionResult<Participant> GetParticipant(
        int meetId,
        int participantId)
    {
        Participant? participant =
            _participantService.GetParticipant(meetId, participantId);

        return participant == null ? NotFound() : Ok(participant);
    }

    [Authorize(Policy = MeetOrganizerRequirement.PolicyName)]
    [HttpPost]
    public ActionResult<Participant> CreateParticipant(
        int meetId,
        [FromBody] CreateParticipantDto dto)
    {
        Participant? participant =
            _participantService.CreateParticipant(meetId, dto);

        if (participant == null)
        {
            return NotFound();
        }

        return CreatedAtAction(
            nameof(GetParticipant),
            new { meetId, participantId = participant.Id },
            participant);
    }

    [Authorize(Policy = MeetOrganizerRequirement.PolicyName)]
    [HttpPut("{participantId:int}")]
    public ActionResult<Participant> UpdateParticipant(
        int meetId,
        int participantId,
        [FromBody] UpdateParticipantDto dto)
    {
        Participant? participant = _participantService.UpdateParticipant(
            meetId,
            participantId,
            dto);

        return participant == null ? NotFound() : Ok(participant);
    }

    [Authorize(Policy = MeetOrganizerRequirement.PolicyName)]
    [HttpDelete("{participantId:int}")]
    public IActionResult DeleteParticipant(int meetId, int participantId)
    {
        bool deleted = _participantService.DeleteParticipant(
            meetId,
            participantId);

        return deleted ? NoContent() : NotFound();
    }
}
