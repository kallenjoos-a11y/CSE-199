using System.Net;
using System.Text.Json.Nodes;
using BeThere.Services.Import.Reader;
using MeetM.Models;

namespace BeThere.Tests;

// The Gemini reader's request and response handling, without calling Google.
public class GeminiScheduleReaderTests
{
    private static readonly Meet Meet = new()
    {
        Name = "Spring Invite",
        Location = "Pine Field",
        StartDate = new DateOnly(2027, 4, 10),
        EndDate = new DateOnly(2027, 4, 10),
        TimeZoneId = "America/Denver",
        Sport = "track",
    };

    [Fact]
    public void BuildRequest_SendsTheFileInstructionsAndSchema()
    {
        var upload = new ScheduleUpload(new byte[] { 0x25, 0x50, 0x44, 0x46 }, "application/pdf", "heat-sheet.pdf");

        JsonObject body = GeminiScheduleReader.BuildRequest(upload, Meet, new ScheduleReaderOptions { Provider = "Gemini" });

        Assert.Equal(SchedulePrompt.System, body["systemInstruction"]!["parts"]![0]!["text"]!.GetValue<string>());
        JsonNode file = body["contents"]![0]!["parts"]![0]!["inline_data"]!;
        Assert.Equal("application/pdf", file["mime_type"]!.GetValue<string>());
        Assert.Equal("JVBERg==", file["data"]!.GetValue<string>());
        Assert.Contains("Pine Field", body["contents"]![0]!["parts"]![1]!["text"]!.GetValue<string>());
        JsonNode format = body["generationConfig"]!["responseFormat"]!["text"]!;
        Assert.Equal("APPLICATION_JSON", format["mimeType"]!.GetValue<string>());
        Assert.NotNull(format["schema"]!["properties"]!["events"]);
    }

    [Fact]
    public void ReadResponse_SkipsThoughtsAndCountsThinkingAsOutput()
    {
        JsonNode response = JsonNode.Parse("""
            {"candidates":[{"content":{"parts":[
                {"text":"thinking about lanes","thought":true},
                {"text":"{\"events\":[],"},
                {"text":"\"people\":[],\"entries\":[],\"notes\":[]}"}]},
              "finishReason":"STOP"}],
             "usageMetadata":{"promptTokenCount":1800,"candidatesTokenCount":400,"thoughtsTokenCount":900}}
            """)!;

        var (answer, finish, usage) = GeminiScheduleReader.ReadResponse(response);

        Assert.Equal("{\"events\":[],\"people\":[],\"entries\":[],\"notes\":[]}", answer);
        Assert.Equal("STOP", finish);
        Assert.Equal(new ReadUsage(1800, 1300), usage);
    }

    [Fact]
    public void ReadResponse_ReportsABlockedPrompt()
    {
        var (answer, finish, _) = GeminiScheduleReader.ReadResponse(
            JsonNode.Parse("""{"promptFeedback":{"blockReason":"SAFETY"}}"""));

        Assert.Equal("", answer);
        Assert.Equal("SAFETY", finish);
    }

    [Theory]
    [InlineData("Claude", null, "high")]
    [InlineData("Gemini", null, "low")]
    [InlineData("Gemini", "Medium", "medium")]
    public void Options_PickTheProvidersDefaultThinkingLevel(string provider, string? effort, string expected) =>
        Assert.Equal(expected, new ScheduleReaderOptions { Provider = provider, Effort = effort }.EffectiveEffort);

    [Theory]
    [InlineData("Claude", null, "claude-opus-5-5")]
    [InlineData("gemini", null, "gemini-3.8-flash")]
    [InlineData("Gemini", "gemini-3.5-flash-lite", "gemini-3.5-flash-lite")]
    public void Options_PickTheProvidersDefaultModel(string provider, string? model, string expected) =>
        Assert.Equal(expected, new ScheduleReaderOptions { Provider = provider, Model = model }.EffectiveModel);
}

// Retries when Gemini is busy, against a fake HTTP server.
[Collection("GeminiRetries")]
public class GeminiRetryTests : IDisposable
{
    private readonly IReadOnlyList<TimeSpan> _savedDelays = GeminiScheduleReader.RetryDelays;

    public GeminiRetryTests() =>
        GeminiScheduleReader.RetryDelays = new[] { TimeSpan.Zero, TimeSpan.Zero, TimeSpan.Zero };

    public void Dispose() => GeminiScheduleReader.RetryDelays = _savedDelays;

    private const string Answer = """
        {"candidates":[{"content":{"parts":[{"text":"{\"events\":[],\"people\":[{\"key\":\"p1\",\"name\":\"Ava Thompson\",\"team\":null,\"warnings\":[]}],\"entries\":[],\"notes\":[]}"}]},"finishReason":"STOP"}],
         "usageMetadata":{"promptTokenCount":10,"candidatesTokenCount":5}}
        """;

    private sealed class ScriptedHandler(params HttpStatusCode[] statuses) : HttpMessageHandler
    {
        public int Calls { get; private set; }
        public string? LastBody { get; private set; }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            LastBody = await request.Content!.ReadAsStringAsync(cancellationToken);
            HttpStatusCode status = statuses[Math.Min(Calls, statuses.Length - 1)];
            Calls++;
            return new HttpResponseMessage(status)
            {
                Content = new StringContent(status == HttpStatusCode.OK ? Answer : """{"error":{"code":503,"status":"UNAVAILABLE"}}"""),
            };
        }
    }

    private sealed class Factory(HttpMessageHandler handler) : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => new(handler, disposeHandler: false);
    }

    private static GeminiScheduleReader Reader(ScriptedHandler handler) => new(
        Microsoft.Extensions.Options.Options.Create(new ScheduleReaderOptions { Provider = "Gemini", ApiKey = "test" }),
        Microsoft.Extensions.Logging.Abstractions.NullLogger<GeminiScheduleReader>.Instance,
        new Factory(handler));

    private static readonly ScheduleUpload Photo = new(new byte[] { 0xFF, 0xD8, 0xFF }, "image/jpeg", "photo.jpg");

    private static readonly Meet Meet = new()
    {
        Name = "Spring Invite", Location = "Pine Field", StartDate = new DateOnly(2027, 4, 10),
        EndDate = new DateOnly(2027, 4, 10), TimeZoneId = "America/Denver", Sport = "track",
    };

    [Fact]
    public async Task Read_TriesAgainWhenGeminiIsBusy()
    {
        var handler = new ScriptedHandler(HttpStatusCode.ServiceUnavailable, HttpStatusCode.ServiceUnavailable, HttpStatusCode.OK);

        ScheduleReadResult result = await Reader(handler).ReadAsync(Photo, Meet, CancellationToken.None);

        Assert.Equal(3, handler.Calls);
        Assert.Equal("Ava Thompson", result.Draft.People.Single().Name);
        Assert.Contains("\"thinkingLevel\":\"low\"", handler.LastBody);
    }

    [Fact]
    public async Task Read_GivesUpWithAPlainMessageAfterFourTries()
    {
        var handler = new ScriptedHandler(HttpStatusCode.ServiceUnavailable);

        var error = await Assert.ThrowsAsync<ScheduleReadException>(
            () => Reader(handler).ReadAsync(Photo, Meet, CancellationToken.None));

        Assert.Equal(4, handler.Calls);
        Assert.Contains("very busy", error.Message);
    }

    [Fact]
    public async Task Read_DoesNotRetryARejectedKey()
    {
        var handler = new ScriptedHandler(HttpStatusCode.Forbidden);

        await Assert.ThrowsAsync<ScheduleReadException>(
            () => Reader(handler).ReadAsync(Photo, Meet, CancellationToken.None));

        Assert.Equal(1, handler.Calls);
    }
}
