using BeThere.Dtos;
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

    [HttpPost]
    public ActionResult<Registration> CreateRegistration(
        int meetId,
        [FromBody] CreateRegistrationDto dto)
    {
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

    [HttpDelete("{registrationId:int}")]
    public IActionResult DeleteRegistration(int meetId, int registrationId)
    {
        bool deleted = _registrationService.DeleteRegistration(
            meetId,
            registrationId);

        return deleted ? NoContent() : NotFound();
    }
}
