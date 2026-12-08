using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BeThere.Migrations
{
    /// <inheritdoc />
    public partial class AddSportAndDetails : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Details",
                table: "Registrations",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Sport",
                table: "Meets",
                type: "TEXT",
                maxLength: 30,
                nullable: false,
                defaultValue: "track");

            migrationBuilder.AddColumn<string>(
                name: "Details",
                table: "Events",
                type: "TEXT",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Details",
                table: "Registrations");

            migrationBuilder.DropColumn(
                name: "Sport",
                table: "Meets");

            migrationBuilder.DropColumn(
                name: "Details",
                table: "Events");
        }
    }
}
