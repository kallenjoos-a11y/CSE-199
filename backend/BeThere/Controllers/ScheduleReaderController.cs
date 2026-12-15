using BeThere.Auth;
using BeThere.Services.Import.Reader;
using MeetDb.Data;
using MeetM.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace BeThere.Controllers;

/// <summary>
/// Reads a photo or PDF of a paper schedule into an import draft. Nothing is
/// saved here: the draft goes to the Import tab's preview, and the organizer
/// saves it with POST /bt/meet/{id}/import like any other draft.
/// </summary>
[ApiController]
[Route("bt/meet/{meetId:int}/import")]
[Authorize(Policy = MeetOrganizerRequirement.PolicyName)]
public class ScheduleReaderController : ControllerBase
{
    private readonly IScheduleReader _reader;
    private readonly MeetDbContext _context;
    private readonly ScheduleReaderOptions _options;

    public ScheduleReaderController(
        IScheduleReader reader,
        MeetDbContext context,
        IOptions<ScheduleReaderOptions> options)
    {
        _reader = reader;
        _context = context;
        _options = options.Value;
    }

    public record ReaderStatus(bool Available, string Name);

    public record ReadResponse(Dtos.MeetImportDraft Draft, List<string> Notes, string ReadBy);

    /// <summary>Whether this server can read paper schedules (an API key is set).</summary>
    [HttpGet("reader")]
    public ActionResult<ReaderStatus> Status(int meetId) =>
        new ReaderStatus(_reader.IsAvailable, _reader.Name);

    [HttpPost("read")]
    [RequestSizeLimit(32_000_000)]
    public async Task<ActionResult<ReadResponse>> Read(
        int meetId,
        IFormFile? file,
        CancellationToken cancellationToken)
    {
        if (!_reader.IsAvailable)
        {
            return Problem(
                title: "Reading paper schedules is not set up on this server yet.",
                statusCode: StatusCodes.Status503ServiceUnavailable);
        }

        if (file == null || file.Length == 0)
        {
            return Problem(title: "Choose a photo or PDF of the schedule.", statusCode: 400);
        }

        if (file.Length > _options.MaxFileBytes)
        {
            return Problem(
                title: $"That file is too big. Use one under {_options.MaxFileBytes / 1_000_000} MB.",
                statusCode: 400);
        }

        string? mediaType = MediaTypeOf(file);
        if (mediaType == null)
        {
            string message = IsHeic(file)
                ? "iPhone HEIC photos can't be read yet. Take the photo with Camera set to \"Most Compatible\", or export it as a JPEG."
                : "Upload a JPEG, PNG, GIF or WebP photo, or a PDF.";
            return Problem(title: message, statusCode: StatusCodes.Status415UnsupportedMediaType);
        }

        Meet? meet = await _context.Meets.SingleOrDefaultAsync(item => item.Id == meetId, cancellationToken);
        if (meet == null) return NotFound();

        byte[] bytes;
        using (var stream = new MemoryStream())
        {
            await file.CopyToAsync(stream, cancellationToken);
            bytes = stream.ToArray();
        }

        try
        {
            ScheduleReadResult result = await _reader.ReadAsync(
                new ScheduleUpload(bytes, mediaType, file.FileName), meet, cancellationToken);
            return new ReadResponse(result.Draft, result.Notes, result.ReadBy);
        }
        catch (ScheduleReadException exception)
        {
            return Problem(title: exception.Message, statusCode: StatusCodes.Status422UnprocessableEntity);
        }
    }

    /// <summary>
    /// The file's type from its first bytes, not its name or the browser's
    /// guess, so a renamed file can't slip through as something else.
    /// </summary>
    public static string? MediaTypeOf(IFormFile file)
    {
        Span<byte> head = stackalloc byte[12];
        using Stream stream = file.OpenReadStream();
        int read = stream.Read(head);
        return Sniff(head[..read]);
    }

    public static string? Sniff(ReadOnlySpan<byte> head)
    {
        if (head.StartsWith("%PDF"u8)) return ClaudeScheduleReader.PdfType;
        if (head.StartsWith(new byte[] { 0xFF, 0xD8, 0xFF })) return "image/jpeg";
        if (head.StartsWith(new byte[] { 0x89, 0x50, 0x4E, 0x47 })) return "image/png";
        if (head.StartsWith("GIF8"u8)) return "image/gif";
        if (head.Length >= 12 && head[..4].SequenceEqual("RIFF"u8) && head[8..12].SequenceEqual("WEBP"u8))
        {
            return "image/webp";
        }
        return null;
    }

    private static bool IsHeic(IFormFile file) =>
        file.FileName.EndsWith(".heic", StringComparison.OrdinalIgnoreCase) ||
        file.FileName.EndsWith(".heif", StringComparison.OrdinalIgnoreCase) ||
        file.ContentType.Contains("heic", StringComparison.OrdinalIgnoreCase) ||
        file.ContentType.Contains("heif", StringComparison.OrdinalIgnoreCase);
}
