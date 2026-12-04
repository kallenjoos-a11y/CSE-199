using MeetCG.Services;

namespace BeThere.Tests;

public class MeetCodeGeneratorTests
{
    // Same alphabet as MeetCodeGenerator: no 0/O or 1/I, to avoid look-alikes.
    private const string AllowedCharacters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    [Fact]
    public void Generate_ReturnsFourCharactersFromTheAllowedAlphabet()
    {
        MeetCodeGenerator generator = new();

        for (int i = 0; i < 500; i++)
        {
            string code = generator.Generate();

            Assert.Equal(4, code.Length);
            Assert.All(code, character =>
                Assert.Contains(character, AllowedCharacters));
        }
    }

    [Fact]
    public void Generate_ProducesVariedCodes()
    {
        MeetCodeGenerator generator = new();

        HashSet<string> codes = Enumerable.Range(0, 100)
            .Select(_ => generator.Generate())
            .ToHashSet();

        // 32^4 ≈ 1 million possible codes, so 100 draws should almost never repeat.
        Assert.True(codes.Count > 95);
    }
}
