using Anthropic;
using Anthropic.Exceptions;
using Anthropic.Models.Beta.Messages;
using MeetM.Models;
using Microsoft.Extensions.Options;

namespace BeThere.Services.Import.Reader;

/// <summary>
/// Reads a schedule with Claude through the official Anthropic C# SDK: one
/// Messages API request with the file, the instructions and the answer
/// schema (structured outputs), so the reply is always JSON in the import
/// draft's shape.
/// </summary>
public class ClaudeScheduleReader : IScheduleReader
{
    // Photos (JPEG, PNG, GIF, WebP) go in as image blocks; PDFs as documents.
    public const string PdfType = "application/pdf";

    private readonly ScheduleReaderOptions _options;
    private readonly ILogger<ClaudeScheduleReader> _logger;
    private readonly AnthropicClient _client;

    public ClaudeScheduleReader(
        IOptions<ScheduleReaderOptions> options,
        ILogger<ClaudeScheduleReader> logger)
    {
        _options = options.Value;
        _logger = logger;
        _client = new AnthropicClient { ApiKey = ApiKey(_options) };
    }

    /// <summary>The configured key, or ANTHROPIC_API_KEY, or null.</summary>
    public static string? ApiKey(ScheduleReaderOptions options) =>
        !string.IsNullOrWhiteSpace(options.ApiKey)
            ? options.ApiKey
            : Environment.GetEnvironmentVariable("ANTHROPIC_API_KEY") is { Length: > 0 } key ? key : null;

    public bool IsAvailable => true;

    public string Name => $"Claude ({_options.Model})";

    public async Task<ScheduleReadResult> ReadAsync(
        ScheduleUpload upload,
        Meet meet,
        CancellationToken cancellationToken)
    {
        string data = Convert.ToBase64String(upload.Bytes);
        BetaContentBlockParam file = upload.MediaType == PdfType
            ? new BetaRequestDocumentBlock { Source = new BetaBase64PdfSource { Data = data } }
            : new BetaImageBlockParam
            {
                Source = new BetaBase64ImageSource { Data = data, MediaType = upload.MediaType },
            };

        var request = new MessageCreateParams
        {
            Model = _options.Model,
            MaxTokens = _options.MaxTokens,
            // Claude Opus 5.5 always thinks; effort sets how hard. Reading a
            // messy photo is worth "high".
            OutputConfig = new BetaOutputConfig
            {
                Effort = _options.Effort,
                Format = new BetaJsonOutputFormat { Schema = SchedulePrompt.AnswerSchema(meet) },
            },
            // If a safety check ever declines the request, let the API retry it
            // on its recommended fallback model instead of failing the upload.
            Betas = ["server-side-fallback-2026-07-01"],
            Fallbacks = new Default(),
            System = SchedulePrompt.System,
            Messages =
            [
                new BetaUserMessageParam
                {
                    Content = new List<BetaContentBlockParam>
                    {
                        file,
                        new BetaTextBlockParam { Text = SchedulePrompt.MeetContext(meet) },
                    },
                },
            ],
        };

        // Streamed, because a big meet can take a few minutes to read and a
        // long silent request can time out. Only the text is kept.
        var answer = new System.Text.StringBuilder();
        string? stop = null;
        long inputTokens = 0, outputTokens = 0;
        try
        {
            await foreach (BetaRawMessageStreamEvent streamEvent in
                _client.Beta.Messages.CreateStreaming(request, cancellationToken))
            {
                if (streamEvent.TryPickStart(out var start))
                {
                    inputTokens = start.Message.Usage.InputTokens;
                }
                else if (streamEvent.TryPickContentBlockDelta(out var delta) &&
                         delta.Delta.TryPickText(out var text))
                {
                    answer.Append(text.Text);
                }
                else if (streamEvent.TryPickDelta(out var messageDelta))
                {
                    stop = messageDelta.Delta.StopReason?.Raw();
                    outputTokens = messageDelta.Usage.OutputTokens;
                }
            }
        }
        catch (AnthropicRateLimitException exception)
        {
            throw new ScheduleReadException("The schedule reader is busy. Try again in a minute.", exception);
        }
        catch (AnthropicApiException exception) when ((int)exception.StatusCode is 401 or 403)
        {
            _logger.LogError(exception, "Anthropic rejected the API key.");
            throw new ScheduleReadException(
                "The schedule reader's API key was rejected. Check the key in the server settings.", exception);
        }
        catch (Exception exception) when (
            exception is not ScheduleReadException && !cancellationToken.IsCancellationRequested)
        {
            // API errors, a dropped connection or a timeout: log the detail,
            // show the organizer one plain sentence.
            _logger.LogError(exception, "Reading a schedule failed.");
            throw new ScheduleReadException(
                "The schedule couldn't be read right now. Try again, or paste it as a spreadsheet instead.", exception);
        }

        _logger.LogInformation(
            "Read {File} with {Model}: {Input} input and {Output} output tokens, stop reason {Stop}.",
            upload.FileName, _options.Model, inputTokens, outputTokens, stop);

        if (stop == "refusal")
        {
            throw new ScheduleReadException("The schedule reader declined this file. Try a different photo or PDF.");
        }
        if (stop == "max_tokens")
        {
            throw new ScheduleReadException(
                "This schedule is too long to read in one go. Try uploading it a few pages at a time.");
        }

        (var draft, List<string> notes) = DraftCleaner.Clean(answer.ToString(), meet);
        return new ScheduleReadResult(draft, notes, Name, new ReadUsage(inputTokens, outputTokens));
    }
}
