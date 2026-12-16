using System.Text.Json;
using BeThere.Dtos;
using BeThere.Services.Import.Reader;
using MeetM.Models;

namespace BeThere.Tests;

public class DraftScorerTests
{
    private static MeetImportDraft Draft(string json) =>
        JsonSerializer.Deserialize<MeetImportDraft>(json, new JsonSerializerOptions(JsonSerializerDefaults.Web))!;

    private const string Expected = """
        {"events":[
          {"key":"e1","name":"Girls 100m Dash","date":"2027-04-10","start":"09:00","location":"Main Track","details":{"heat":1}},
          {"key":"e2","name":"Mile","date":"2027-04-10","start":"10:00","location":"Main Track"}],
         "people":[{"key":"p1","name":"Ava Thompson","team":"Ridgeview"},{"key":"p2","name":"Jonah Ellis","team":null}],
         "entries":[{"personKey":"p1","eventKey":"e1","details":{"lane":3}},{"personKey":"p2","eventKey":"e2"}]}
        """;

    [Fact]
    public void Compare_GivesFullMarksForTheSameDraftWithOtherKeysAndCase()
    {
        var actual = Draft("""
            {"events":[
              {"key":"x9","name":"MILE","date":"2027-04-10","start":"10:00","location":"main track"},
              {"key":"x1","name":"Girls 100m Dash","date":"2027-04-10","start":"09:00","location":"Main Track","details":{"heat":1}}],
             "people":[{"key":"a","name":"Jonah Ellis"},{"key":"b","name":"Ava Thompson","team":"Ridgeview"}],
             "entries":[{"personKey":"b","eventKey":"x1","details":{"lane":3}},{"personKey":"a","eventKey":"x9"}]}
            """);

        DraftScorer.Score score = DraftScorer.Compare(Draft(Expected), actual);

        Assert.Equal(1, score.Overall);
        Assert.Empty(score.Mistakes);
    }

    [Fact]
    public void Compare_CountsMissingExtraAndWrongFields()
    {
        var actual = Draft("""
            {"events":[
              {"key":"e1","name":"Girls 100m Dash","date":"2027-04-10","start":"09:30","location":"Main Track","details":{"heat":2}},
              {"key":"e2","name":"Long Jump","date":"2027-04-10","start":"11:00","location":"Pit"}],
             "people":[{"key":"p1","name":"Ava Thompson","team":"Ridgeview"}],
             "entries":[{"personKey":"p1","eventKey":"e1","details":{"lane":3}}]}
            """);

        DraftScorer.Score score = DraftScorer.Compare(Draft(Expected), actual);

        Assert.Equal(0.5, score.Events.Precision);
        Assert.Equal(0.5, score.Events.Recall);
        Assert.Equal(1, score.People.Precision);
        Assert.Equal(0.5, score.People.Recall);
        Assert.Equal(0.5, score.Entries.Recall);
        // Checked: start, end, location, heat, Ava's team, lane = 6; start and heat are wrong.
        Assert.Equal(4.0 / 6, score.FieldAccuracy, 3);
        Assert.Contains("Girls 100m Dash start: expected \"09:00\", got \"09:30\"", score.Mistakes);
        Assert.Contains("Extra event: Long Jump on 2027-04-10", score.Mistakes);
        Assert.Contains("Missing person: Jonah Ellis", score.Mistakes);
    }

    [Fact]
    public void AnswerSchema_OnlyAllowsTheSportsDetailFields()
    {
        var meet = new Meet { Sport = "dance" };

        JsonElement schema = JsonSerializer.SerializeToElement(SchedulePrompt.AnswerSchema(meet));
        JsonElement eventDetails = schema.GetProperty("properties").GetProperty("events")
            .GetProperty("items").GetProperty("properties").GetProperty("details");
        JsonElement entryDetails = schema.GetProperty("properties").GetProperty("entries")
            .GetProperty("items").GetProperty("properties").GetProperty("details");

        Assert.Equal(["studio", "category"], eventDetails.GetProperty("properties").EnumerateObject().Select(p => p.Name));
        Assert.Equal(["order"], entryDetails.GetProperty("properties").EnumerateObject().Select(p => p.Name));
        Assert.False(eventDetails.GetProperty("additionalProperties").GetBoolean());
    }
}
