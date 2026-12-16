using ExpenseTracker.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ExpenseTracker.Infrastructure.Persistence.Configuration
{
    public class ExpenseConfiguration : IEntityTypeConfiguration<Expense>
    {
        public void Configure(EntityTypeBuilder<Expense> builder)
        {
            builder.HasKey(e => e.Id);

            builder.Property(e => e.Amount).HasPrecision(18, 2).IsRequired();
            builder.Property(e => e.Date).IsRequired();
            builder.Property(e => e.PaymentMethod).HasConversion<string>().HasMaxLength(20).IsRequired();
            builder.Property(e => e.Note).HasMaxLength(500);

            // Category rows are never removed while expenses use them (the service blocks it).
            builder.HasOne(e => e.Category)
                .WithMany()
                .HasForeignKey(e => e.CategoryId)
                .OnDelete(DeleteBehavior.Restrict);

            // Every list query filters by user and date.
            builder.HasIndex(e => new { e.UserId, e.Date });

            // Soft-deleted rows are invisible to every normal query.
            builder.HasQueryFilter(e => !e.IsDeleted);
        }
    }
}
