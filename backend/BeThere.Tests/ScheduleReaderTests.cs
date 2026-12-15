using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using BeThere.Controllers;
using BeThere.Services.Import.Reader;
using BeThere.Tests.Infrastructure;
using MeetM.Models;

namespace BeThere.Tests;

public class ScheduleReaderTests : ApiTestBase
{
    private static readonly FakeScheduleReader Reader = new();

    // A PNG's first bytes are enough for the type check; the fake never looks further.
    private static readonly byte[] Png = { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0 };

    public ScheduleReaderTests()
        : base(new BeThereApiFactory { ScheduleReader = Reader })
    {
        Reader.FailWith = null;
        Reader.AnswerJson = """
            {
              "events": [
                {"key":"a","name":"Girls 100m Dash","date":"2026-12-12","start":"9:00 AM","end":null,"location":"","details":{"heat":2},"warnings":[]},
                {"key":"b","name":"Long Jump","date":"2026-12-13","start":"13:30","end":"14:15","location":"Pit B","details":{"heat":null},"warnings":["Start time is smudged."]}
              ],
              "people": [
                {"key":"x","name":"Maya Lopez","team":"Aurora TC","warnings":[]},
                {"key":"y","name":"Theo Park","team":null,"warnings":[]}
              ],
              "entries": [
                {"personKey":"x","eventKey":"a","details":{"lane":5},"warnings":[]},
                {"personKey":"x","eventKey":"a","details":{"lane":5},"warnings":[]},
                {"personKey":"y","eventKey":"b","details":{"lane":null},"warnings":[]},
                {"personKey":"z","eventKey":"b","details":{"lane":1},"warnings":[]}
              ],
              "notes": ["Page 2 was cut off."]
            }
            """;
    }

    private static MultipartFormDataContent Upload(byte[] bytes, string fileName, string contentType = "image/png")
    {
        var file = new ByteArrayContent(bytes);
        file.Headers.ContentType = new MediaTypeHeaderValue(contentType);
        return new MultipartFormDataContent { { file, "file", fileName } };
    }

    [Fact]
    public async Task Read_ReturnsACleanDraftAndSavesNothing()
    {
        Meet meet = await CreateMeetAsync();

        HttpResponseMessage response = await Client.PostAsync(
            $"/bt/meet/{meet.Id}/import/read", Upload(Png, "schedule.png"));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        JsonElement body = await response.Content.ReadFromJsonAsync<JsonElement>();
        JsonElement draft = body.GetProperty("draft");

        JsonElement dash = draft.GetProperty("events")[0];
        Assert.Equal("e1", dash.GetProperty("key").GetString());
        Assert.Equal("09:00", dash.GetProperty("start").GetString());
        Assert.Equal("Test Stadium", dash.GetProperty("location").GetString());
        Assert.Contains("Test Stadium", dash.GetProperty("warnings")[0].GetString());

        // The duplicate entry is merged and the one for an unknown person is left out, with a note.
        Assert.Equal(2, draft.GetProperty("entries").GetArrayLength());
        Assert.Equal("p1", draft.GetProperty("entries")[0].GetProperty("personKey").GetString());
        Assert.Equal(2, body.GetProperty("notes").GetArrayLength());
        Assert.Equal("Fake reader", body.GetProperty("readBy").GetString());
        Assert.Equal("image/png", Reader.LastUpload!.MediaType);

        List<Event> events = (await Client.GetFromJsonAsync<List<Event>>($"/bt/meet/{meet.Id}/events"))!;
        Assert.Empty(events);
    }

    [Fact]
    public async Task Read_DraftCanBeImportedAsIs()
    {
        Meet meet = await CreateMeetAsync();
        HttpResponseMessage read = await Client.PostAsync(
            $"/bt/meet/{meet.Id}/import/read", Upload(Png, "schedule.png"));
        JsonElement draft = (await read.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("draft");

        HttpResponseMessage saved = await Client.PostAsJsonAsync($"/bt/meet/{meet.Id}/import", draft);

        Assert.Equal(HttpStatusCode.OK, saved.StatusCode);
    }

    [Fact]
    public async Task Read_ChecksTheFileTypeFromItsBytes()
    {
        Meet meet = await CreateMeetAsync();

        HttpResponseMessage text = await Client.PostAsync(
            $"/bt/meet/{meet.Id}/import/read", Upload("name,time"u8.ToArray(), "renamed.png"));
        HttpResponseMessage heic = await Client.PostAsync(
            $"/bt/meet/{meet.Id}/import/read", Upload(new byte[] { 0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70 }, "IMG_0001.HEIC", "image/heic"));

        Assert.Equal(HttpStatusCode.UnsupportedMediaType, text.StatusCode);
        Assert.Equal(HttpStatusCode.UnsupportedMediaType, heic.StatusCode);
        Assert.Contains("HEIC", await heic.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Read_ShowsTheReadersMessageWhenItFails()
    {
        Meet meet = await CreateMeetAsync();
        Reader.FailWith = "The schedule reader declined this file.";

        HttpResponseMessage response = await Client.PostAsync(
            $"/bt/meet/{meet.Id}/import/read", Upload(Png, "schedule.png"));

        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
        Assert.Contains("declined", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Read_IsForOrganizersOnly()
    {
        Meet meet = await CreateMeetAsync();

        HttpResponseMessage response = await AnonymousClient.PostAsync(
            $"/bt/meet/{meet.Id}/import/read", Upload(Png, "schedule.png"));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Theory]
    [InlineData(new byte[] { 0x25, 0x50, 0x44, 0x46, 0x2D }, "application/pdf")]
    [InlineData(new byte[] { 0xFF, 0xD8, 0xFF, 0xE0 }, "image/jpeg")]
    [InlineData(new byte[] { 0x47, 0x49, 0x46, 0x38, 0x39, 0x61 }, "image/gif")]
    [InlineData(new byte[] { 0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50 }, "image/webp")]
    [InlineData(new byte[] { 0x6E, 0x61, 0x6D, 0x65 }, null)]
    public void Sniff_RecognizesPhotosAndPdfs(byte[] head, string? expected) =>
        Assert.Equal(expected, ScheduleReaderController.Sniff(head));
}

public class ScheduleReaderNotSetUpTests : ApiTestBase
{
    [Fact]
    public async Task Status_SaysNotSetUpAndReadingExplainsIt()
    {
        Meet meet = await CreateMeetAsync();

        JsonElement status = await Client.GetFromJsonAsync<JsonElement>($"/bt/meet/{meet.Id}/import/reader");
        HttpResponseMessage read = await Client.PostAsync(
            $"/bt/meet/{meet.Id}/import/read",
            new MultipartFormDataContent { { new ByteArrayContent(new byte[] { 0x25, 0x50, 0x44, 0x46 }), "file", "a.pdf" } });

        Assert.False(status.GetProperty("available").GetBoolean());
        Assert.Equal(HttpStatusCode.ServiceUnavailable, read.StatusCode);
        Assert.Contains("not set up", await read.Content.ReadAsStringAsync());
    }
}

public class DraftCleanerTests
{
    private static readonly Meet OneDayMeet = new()
    {
        Name = "Fall Classic",
        Location = "North Field",
        StartDate = new DateOnly(2026, 10, 3),
        EndDate = new DateOnly(2026, 10, 3),
        Sport = "track",
    };

    [Theory]
    [InlineData("9:00", "09:00")]
    [InlineData("09:05", "09:05")]
    [InlineData("9:00 AM", "09:00")]
    [InlineData("2:30 pm", "14:30")]
    [InlineData("2 PM", "14:00")]
    [InlineData("13:45", "13:45")]
    [InlineData("to follow", "")]
    [InlineData("", "")]
    public void NormalizeTime_Writes24HourTimes(string input, string expected) =>
        Assert.Equal(expected, DraftCleaner.NormalizeTime(input, out _));

    [Fact]
    public void Clean_FillsTheDateOfAOneDayMeetAndWarnsOutsideMeetDays()
    {
        var (draft, _) = DraftCleaner.Clean("""
            {"events":[
              {"key":"e1","name":"Mile","date":"","start":"10:00","end":null,"location":"Track","details":null,"warnings":[]},
              {"key":"e2","name":"Relay","date":"2026-10-09","start":"11:00","end":null,"location":"Track","details":null,"warnings":[]}
            ],"people":[],"entries":[],"notes":[]}
            """, OneDayMeet);

        Assert.Equal("2026-10-03", draft.Events[0].Date);
        Assert.Contains(draft.Events[1].Warnings!, warning => warning.Contains("outside the meet days"));
    }

    [Fact]
    public void Clean_DropsNullDetailsAndBlankPeople()
    {
        var (draft, _) = DraftCleaner.Clean("""
            {"events":[{"key":"e1","name":"Mile","date":"2026-10-03","start":"10:00","end":null,"location":"Track","details":{"heat":null},"warnings":[]}],
             "people":[{"key":"p1","name":"  ","team":null,"warnings":[]}],"entries":[],"notes":[]}
            """, OneDayMeet);

        Assert.Null(draft.Events[0].Details);
        Assert.Empty(draft.People);
    }

    [Fact]
    public void Clean_TurnsBrokenJsonIntoAReadableError()
    {
        var error = Assert.Throws<ScheduleReadException>(() => DraftCleaner.Clean("{\"events\": [", OneDayMeet));
        Assert.Contains("isn't a meet", error.Message);
    }
}
