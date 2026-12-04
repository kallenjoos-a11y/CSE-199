using MeetCG.Services;
using MeetDb.Data;
using MeetS.Services;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();

//TODO change from in memory database to sqlLite

builder.Services.AddDbContext<MeetDbContext>(options => 
    options.UseSqlite(
        builder.Configuration.GetConnectionString("MeetDatabase")));

builder.Services.AddScoped<MeetService>();
builder.Services.AddScoped<EventService>();
builder.Services.AddScoped<ParticipantService>();
builder.Services.AddScoped<RegistrationService>();

builder.Services.AddSingleton<MeetCodeGenerator>();

var app = builder.Build();

app.MapControllers();

if (app.Environment.IsDevelopment())
{
    using IServiceScope scope = app.Services.CreateScope();
    MeetDbContext context = scope.ServiceProvider
        .GetRequiredService<MeetDbContext>();

    // Bring the local SQLite database up to the latest migration so a fresh
    // clone (or an outdated bethere.db) works before the seeder runs.
    context.Database.Migrate();
    DevelopmentDataSeeder.Seed(context);
}

app.Run();

// Exposes the implicit Program class so integration tests can host the API.
public partial class Program { }
