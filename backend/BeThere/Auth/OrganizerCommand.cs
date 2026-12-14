using MeetDb.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace BeThere.Auth;

/// <summary>
/// The `--add-organizer EMAIL` command. The password is typed at a hidden
/// prompt (or piped in on standard input), so it never appears in the shell
/// history or a config file.
/// </summary>
public static class OrganizerCommand
{
    public static async Task<int> RunAsync(IServiceProvider services, string? email)
    {
        if (string.IsNullOrWhiteSpace(email) || !email.Contains('@'))
        {
            Console.Error.WriteLine("Usage: dotnet BeThere.dll --add-organizer you@example.com");
            return 1;
        }

        using IServiceScope scope = services.CreateScope();
        scope.ServiceProvider.GetRequiredService<MeetDbContext>().Database.Migrate();

        Console.Write($"Password for {email} (10+ characters): ");
        string password = ReadPassword();

        OrganizerAccounts accounts = scope.ServiceProvider.GetRequiredService<OrganizerAccounts>();
        (IdentityUser? user, IReadOnlyList<string> errors) =
            await accounts.CreateOrResetAsync(email, password);

        if (user == null)
        {
            foreach (string error in errors) Console.Error.WriteLine(error);
            return 1;
        }

        int claimed = await accounts.ClaimUnownedMeetsAsync(user);
        Console.WriteLine($"Organizer {email} is ready. Now owns {claimed} meet(s) that had no organizer.");
        return 0;
    }

    private static string ReadPassword()
    {
        if (Console.IsInputRedirected)
        {
            return Console.ReadLine() ?? string.Empty;
        }

        var password = new System.Text.StringBuilder();
        while (true)
        {
            ConsoleKeyInfo key = Console.ReadKey(intercept: true);
            if (key.Key == ConsoleKey.Enter) break;
            if (key.Key == ConsoleKey.Backspace)
            {
                if (password.Length > 0) password.Length--;
                continue;
            }
            if (!char.IsControl(key.KeyChar)) password.Append(key.KeyChar);
        }

        Console.WriteLine();
        return password.ToString();
    }
}
