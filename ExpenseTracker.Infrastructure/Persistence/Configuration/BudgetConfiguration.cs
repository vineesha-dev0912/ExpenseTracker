using ExpenseTracker.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ExpenseTracker.Infrastructure.Persistence.Configuration
{
    public class BudgetConfiguration : IEntityTypeConfiguration<Budget>
    {
        public void Configure(EntityTypeBuilder<Budget> builder)
        {
            builder.HasKey(b => b.Id);
            builder.Property(b => b.MonthlyLimit).HasPrecision(18, 2).IsRequired();
            builder.Property(b => b.EffectiveMonth).IsRequired();

            // A budget means nothing without its category, so it goes when the category goes.
            builder.HasOne(b => b.Category)
                .WithMany()
                .HasForeignKey(b => b.CategoryId)
                .OnDelete(DeleteBehavior.Cascade);

            // One budget per user, category and starting month.
            builder.HasIndex(b => new { b.UserId, b.CategoryId, b.EffectiveMonth }).IsUnique();
        }
    }
}
