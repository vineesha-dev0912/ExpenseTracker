using ExpenseTracker.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ExpenseTracker.Infrastructure.Persistence.Configuration
{
    public class CategoryConfiguration : IEntityTypeConfiguration<Category>
    {
        private static readonly DateTime SeedDate = new(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc);

        public void Configure(EntityTypeBuilder<Category> builder)
        {
            builder.HasKey(c => c.Id);

            builder.Property(c => c.Name)
                .IsRequired()
                .HasMaxLength(50);

            builder.HasIndex(c => c.UserId);

            // Fixed ids so the seed data is identical in every database.
            builder.HasData(
                Default("11111111-0000-0000-0000-000000000001", "Food"),
                Default("11111111-0000-0000-0000-000000000002", "Transport"),
                Default("11111111-0000-0000-0000-000000000003", "Bills"),
                Default("11111111-0000-0000-0000-000000000004", "Shopping"),
                Default("11111111-0000-0000-0000-000000000005", "Health"),
                Default("11111111-0000-0000-0000-000000000006", "Entertainment"),
                Default("11111111-0000-0000-0000-000000000007", "Other"));
        }

        private static Category Default(string id, string name) => new()
        {
            Id = Guid.Parse(id), Name = name, IsDefault = true, UserId = null, CreatedAt = SeedDate
        };
    }
}
