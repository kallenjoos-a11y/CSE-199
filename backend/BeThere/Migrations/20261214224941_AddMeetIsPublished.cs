using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BeThere.Migrations
{
    /// <inheritdoc />
    public partial class AddMeetIsPublished : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "IsPublished",
                table: "Meets",
                type: "INTEGER",
                nullable: false,
                // Meets that already exist stay visible to spectators.
                // New meets are created as drafts by MeetService.
                defaultValue: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "IsPublished",
                table: "Meets");
        }
    }
}
