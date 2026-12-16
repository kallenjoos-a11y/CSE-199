using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using MeetM.Models;
using Microsoft.Extensions.Options;

namespace BeThere.Services.Import.Reader;

/// <summary>
/// Reads a schedule with Google's Gemini API (generateContent over REST):
/// the same prompt, meet facts and answer schema as ClaudeScheduleReader, so
/// the two can be compared in the eval. Chosen with ScheduleReader__Provider=Gemini.
///
/// Gemini's free tier lets Google use what you send to improve its products,
/// and its terms ask you not to send personal information there, so use a
/// free key with sample schedules only. See docs/ai-schedule-reader.md.
/// </summary>
public class GeminiScheduleReader : IScheduleReader
{
    public const string HttpClientName = "gemini";

    private const string Endpoint = "https://generativelanguage.googleapis.com/v1beta/models/";

    private readonly ScheduleReaderOptions _options;
    private readonly ILogger<GeminiScheduleReader> _logger;
    private readonly HttpClient _http;

    public GeminiScheduleReader(
        IOptions<ScheduleReaderOptions> options,
        ILogger<GeminiScheduleReader> logger,
        IHttpClientFactory httpClientFactory)
    {
        _options = options.Value;
        _logger = logger;
        _http = httpClientFactory.CreateClient(HttpClientName);
    }

    public bool IsAvailable => true;

    public string Name => $"Gemini ({_options.EffectiveModel})";

    public async Task<ScheduleReadResult> ReadAsync(
        ScheduleUpload upload,
        Meet meet,
        CancellationToken cancellationToken)
    {
        JsonObject body = BuildRequest(upload, meet, _options);

        using var request = new HttpRequestMessage(
            HttpMethod.Post, $"{Endpoint}{Uri.EscapeDataString(_options.EffectiveModel)}:generateContent")
        {
            Content = JsonContent.Create(body),
        };
        request.Headers.Add("x-goog-api-key", _options.EffectiveApiKey());

        JsonNode? response;
        try
        {
            using HttpResponseMessage reply = await _http.SendAsync(request, cancellationToken);
            if (!reply.IsSuccessStatusCode)
            {
                string detail = await reply.Content.ReadAsStringAsync(cancellationToken);
                _logger.LogError("Gemini answered {Status}: {Detail}", (int)reply.StatusCode, detail);
                throw new ScheduleReadException(reply.StatusCode switch
                {
                    HttpStatusCode.TooManyRequests =>
                        "The free Gemini quota is used up for now. Try again in a minute, or tomorrow.",
                    HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden =>
                        "The schedule reader's API key was rejected. Check the key in the server settings.",
                    HttpStatusCode.BadRequest when detail.Contains("API_KEY_INVALID") =>
                        "The schedule reader's API key was rejected. Check the key in the server settings.",
                    _ => "The schedule couldn't be read right now. Try again, or paste it as a spreadsheet instead.",
                });
            }
            response = await reply.Content.ReadFromJsonAsync<JsonNode>(cancellationToken);
        }
        catch (Exception exception) when (
            exception is not ScheduleReadException && !cancellationToken.IsCancellationRequested)
        {
            _logger.LogError(exception, "Reading a schedule with Gemini failed.");
            throw new ScheduleReadException(
                "The schedule couldn't be read right now. Try again, or paste it as a spreadsheet instead.", exception);
        }

        (string answer, string? finish, ReadUsage usage) = ReadResponse(response);

        _logger.LogInformation(
            "Read {File} with {Model}: {Input} input and {Output} output tokens, finish reason {Finish}.",
            upload.FileName, _options.EffectiveModel, usage.InputTokens, usage.OutputTokens, finish);

        if (finish == "MAX_TOKENS")
        {
            throw new ScheduleReadException(
                "This schedule is too long to read in one go. Try uploading it a few pages at a time.");
        }
        if (finish != "STOP" || answer.Length == 0)
        {
            throw new ScheduleReadException("The schedule reader declined this file. Try a different photo or PDF.");
        }

        (var draft, List<string> notes) = DraftCleaner.Clean(answer, meet);
        return new ScheduleReadResult(draft, notes, Name, usage);
    }

    /// <summary>The generateContent request body. Public so tests can check its shape.</summary>
    public static JsonObject BuildRequest(ScheduleUpload upload, Meet meet, ScheduleReaderOptions options)
    {
        JsonNode schema = JsonSerializer.SerializeToNode(SchedulePrompt.AnswerSchema(meet))!;
        return new JsonObject
        {
            ["systemInstruction"] = new JsonObject
            {
                ["parts"] = new JsonArray(new JsonObject { ["text"] = SchedulePrompt.System }),
            },
            ["contents"] = new JsonArray(new JsonObject
            {
                ["role"] = "user",
                ["parts"] = new JsonArray(
                    new JsonObject
                    {
                        ["inline_data"] = new JsonObject
                        {
                            ["mime_type"] = upload.MediaType,
                            ["data"] = Convert.ToBase64String(upload.Bytes),
                        },
                    },
                    new JsonObject { ["text"] = SchedulePrompt.MeetContext(meet) }),
            }),
            ["generationConfig"] = new JsonObject
            {
                ["maxOutputTokens"] = options.MaxTokens,
                // Structured output: the answer must match the schema.
                ["responseFormat"] = new JsonObject
                {
                    ["text"] = new JsonObject
                    {
                        ["mimeType"] = "APPLICATION_JSON",
                        ["schema"] = schema,
                    },
                },
            },
        };
    }

    /// <summary>The answer text (thought parts left out), why it stopped, and the tokens used.</summary>
    public static (string Answer, string? FinishReason, ReadUsage Usage) ReadResponse(JsonNode? response)
    {
        JsonNode? candidate = response?["candidates"]?[0];
        string? finish = candidate?["finishReason"]?.GetValue<string>()
            ?? response?["promptFeedback"]?["blockReason"]?.GetValue<string>();

        string answer = string.Concat(
            (candidate?["content"]?["parts"]?.AsArray() ?? new JsonArray())
                .Where(part => part?["thought"]?.GetValue<bool>() != true)
                .Select(part => part?["text"]?.GetValue<string>() ?? string.Empty));

        JsonNode? usage = response?["usageMetadata"];
        long Count(string name) => usage?[name]?.GetValue<long>() ?? 0;
        return (answer, finish, new ReadUsage(
            Count("promptTokenCount"),
            Count("candidatesTokenCount") + Count("thoughtsTokenCount")));
    }
}
