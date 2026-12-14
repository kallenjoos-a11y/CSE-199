using BeThere.Auth;
using BeThere.Dtos;
using BeThere.Services.Import;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BeThere.Controllers;

/// <summary>
/// Saves a meet import draft (see MeetImportDraft): from a pasted
/// spreadsheet, a copied meet, or later the paper-schedule AI agent.
/// </summary>
[ApiController]
[Route("bt/meet/{meetId:int}/import")]
public class ImportController : ControllerBase
{
    private readonly MeetImportService _importService;

    public ImportController(MeetImportService importService)
    {
        _importService = importService;
    }

    [Authorize(Policy = MeetOrganizerRequirement.PolicyName)]
    [HttpPost]
    [RequestSizeLimit(5_000_000)]
    public async Task<ActionResult<MeetImportResult>> Import(
        int meetId,
        [FromBody] MeetImportDraft draft,
        CancellationToken cancellationToken)
    {
        (MeetImportResult? result, Dictionary<string, List<string>>? errors) =
            await _importService.ImportAsync(meetId, draft, cancellationToken);

        if (errors != null)
        {
            foreach ((string key, List<string> messages) in errors)
            {
                foreach (string message in messages) ModelState.AddModelError(key, message);
            }
            return ValidationProblem(ModelState);
        }

        if (result == null) return NotFound();

        return Ok(result);
    }
}
