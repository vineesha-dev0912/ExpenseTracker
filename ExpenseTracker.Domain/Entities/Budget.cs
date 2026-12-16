using ExpenseTracker.Domain.Common;

namespace ExpenseTracker.Domain.Entities
{
    /// <summary>
    /// A monthly spending limit for one category. It applies from EffectiveMonth (always the first
    /// day of a month) until the user sets a newer budget for the same category.
    /// </summary>
    public class Budget : BaseEntity
    {
        public Guid UserId { get; set; }
        public Guid CategoryId { get; set; }
        public Category? Category { get; set; }
        public decimal MonthlyLimit { get; set; }
        public DateOnly EffectiveMonth { get; set; }
    }
}
