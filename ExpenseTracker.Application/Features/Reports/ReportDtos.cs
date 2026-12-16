namespace ExpenseTracker.Application.Features.Reports
{
    /// <summary>Optional date range for reports. Default: the current month.</summary>
    public class ReportRangeQuery
    {
        public DateOnly? From { get; set; }
        public DateOnly? To { get; set; }
    }

    public class SummaryQuery
    {
        /// <summary>Any day in the month to report on. Default: this month.</summary>
        public DateOnly? Month { get; set; }
    }

    public class TrendQuery
    {
        /// <summary>How many months to show, ending with the current month.</summary>
        public int Months { get; set; } = 6;
    }

    public class TopCategoriesQuery : ReportRangeQuery
    {
        public int Limit { get; set; } = 5;
    }

    public class SummaryDto
    {
        public DateOnly Month { get; set; }
        public decimal TotalSpend { get; set; }
        public int ExpenseCount { get; set; }
        public decimal PreviousMonthTotal { get; set; }
        /// <summary>Change against the previous month in percent; null when last month was 0.</summary>
        public decimal? ChangePercent { get; set; }
    }

    public class CategoryTotal
    {
        public Guid CategoryId { get; set; }
        public string CategoryName { get; set; } = string.Empty;
        public decimal Total { get; set; }
        public int Count { get; set; }
    }

    public class CategoryBreakdownItemDto : CategoryTotal
    {
        /// <summary>Share of the period's total spend, in percent.</summary>
        public decimal Percent { get; set; }
    }

    public class CategoryBreakdownDto
    {
        public DateOnly From { get; set; }
        public DateOnly To { get; set; }
        public decimal TotalSpend { get; set; }
        public List<CategoryBreakdownItemDto> Items { get; set; } = new();
    }

    public class MonthTotal
    {
        /// <summary>yyyy-MM</summary>
        public string Month { get; set; } = string.Empty;
        public decimal Total { get; set; }
        public int Count { get; set; }
    }
}
