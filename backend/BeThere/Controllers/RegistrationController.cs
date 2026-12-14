using BeThere.Auth;
using Microsoft.AspNetCore.Authorization;
using BeThere.Dtos;
using BeThere.Sports;
using MeetM.Models;
using MeetS.Services;
using Microsoft.AspNetCore.Mvc;

namespace BeThere.Controllers;

[ApiController]
[Route("bt/meet/{meetId:int}/registrations")]
public class RegistrationController : ControllerBase
{
    private readonly RegistrationService _registrationService;

    public RegistrationController(RegistrationService registrationService)
    {
        _registrationService = registrationService;
    }

    [HttpGet]
    public ActionResult<List<Registration>> GetRegistrations(int meetId)
    {
        List<Registration>? registrations =
            _registrationService.GetRegistrationsByMeet(meetId);

        return registrations == null ? NotFound() : Ok(registrations);
    }

    [HttpGet("{registrationId:int}")]
    public ActionResult<Registration> GetRegistration(
        int meetId,
        int registrationId)
    {
        Registration? registration = _registrationService.GetRegistration(
            meetId,
            registrationId);

        return registration == null ? NotFound() : Ok(registration);
    }

    [Authorize(Policy = MeetOrganizerRequirement.PolicyName)]
    [HttpPost]
    public ActionResult<Registration> CreateRegistration(
        int meetId,
        [FromBody] CreateRegistrationDto dto)
    {
        string? sport = _registrationService.GetMeetSport(meetId);
        if (sport == null)
        {
            return NotFound();
        }

        (dto.Details, List<string> errors) = SportTemplates.Validate(
            sport,
            DetailLevel.Registration,
            dto.Details);

        if (errors.Count > 0)
        {
            foreach (string error in errors)
            {
                ModelState.AddModelError(nameof(CreateRegistrationDto.Details), error);
            }

            return ValidationProblem(ModelState);
        }

        if (_registrationService.RegistrationExists(
            meetId,
            dto.ParticipantId,
            dto.EventId))
        {
            return Conflict("This participant is already registered for this event.");
        }

        Registration? registration = _registrationService.CreateRegistration(
            meetId,
            dto);

        if (registration == null)
        {
            return NotFound();
        }

        return CreatedAtAction(
            nameof(GetRegistration),
            new { meetId, registrationId = registration.Id },
            registration);
    }

    /// <summary>Changes an entry's details (lane, order). Nothing else about an entry can change.</summary>
    [Authorize(Policy = MeetOrganizerRequirement.PolicyName)]
    [HttpPut("{registrationId:int}")]
    public ActionResult<Registration> UpdateRegistrationDetails(
        int meetId,
        int registrationId,
        [FromBody] UpdateRegistrationDto dto)
    {
        string? sport = _registrationService.GetMeetSport(meetId);
        if (sport == null)
        {
            return NotFound();
        }

        (dto.Details, List<string> errors) = SportTemplates.Validate(
            sport,
            DetailLevel.Registration,
            dto.Details);

        if (errors.Count > 0)
        {
            foreach (string error in errors)
            {
                ModelState.AddModelError(nameof(UpdateRegistrationDto.Details), error);
            }

            return ValidationProblem(ModelState);
        }

        Registration? registration = _registrationService.UpdateDetails(
            meetId,
            registrationId,
            dto.Details);

        return registration == null ? NotFound() : Ok(registration);
    }

    [Authorize(Policy = MeetOrganizerRequirement.PolicyName)]
    [HttpDelete("{registrationId:int}")]
    public IActionResult DeleteRegistration(int meetId, int registrationId)
    {
        bool deleted = _registrationService.DeleteRegistration(
            meetId,
            registrationId);

        return deleted ? NoContent() : NotFound();
    }
}
