using BeThere.Sports;
using Microsoft.AspNetCore.Mvc;

namespace BeThere.Controllers;

/// <summary>The sports BeThere knows and their detail fields, for the create-meet form.</summary>
[ApiController]
[Route("bt/sports")]
public class SportsController : ControllerBase
{
    [HttpGet]
    public IReadOnlyList<SportTemplate> GetSports() => SportTemplates.All;
}
