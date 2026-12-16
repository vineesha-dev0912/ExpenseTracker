using ExpenseTracker.Domain.Common;

namespace ExpenseTracker.Domain.Entities
{
    public class Expense : BaseEntity
    {
        public Guid UserId { get; set; }
        public Guid CategoryId { get; set; }
        public Category? Category { get; set; }

        /// <summary>Money is always decimal, never float/double.</summary>
        public decimal Amount { get; set; }
        public DateOnly Date { get; set; }
        public PaymentMethod PaymentMethod { get; set; }
        public string? Note { get; set; }

        /// <summary>Soft delete: the row stays so past reports remain accurate.</summary>
        public bool IsDeleted { get; set; }
    }
}
