using ExpenseTracker.Domain.Entities;

namespace ExpenseTracker.Application.Features.Expenses
{
    public class ExpenseDto
    {
        public Guid Id { get; set; }
        public Guid CategoryId { get; set; }
        public string CategoryName { get; set; } = string.Empty;
        public decimal Amount { get; set; }
        public DateOnly Date { get; set; }
        public PaymentMethod PaymentMethod { get; set; }
        public string? Note { get; set; }
        public DateTime CreatedAt { get; set; }
    }

    public class CreateExpenseRequest
    {
        public Guid CategoryId { get; set; }
        public decimal Amount { get; set; }
        public DateOnly Date { get; set; }
        public PaymentMethod PaymentMethod { get; set; }
        public string? Note { get; set; }
    }

    public class UpdateExpenseRequest : CreateExpenseRequest { }

    /// <summary>Filters for the expense list. Everything except paging is optional.</summary>
    public class ExpenseQuery
    {
        public int Page { get; set; } = 1;
        public int PageSize { get; set; } = 20;
        public Guid? CategoryId { get; set; }
        public DateOnly? From { get; set; }
        public DateOnly? To { get; set; }
        public PaymentMethod? PaymentMethod { get; set; }
        /// <summary>Keyword searched in the note (case-insensitive).</summary>
        public string? Search { get; set; }
    }
}
