using ExpenseTracker.Application.Common.Interfaces;

namespace ExpenseTracker.Application.Features.Reports
{
    public class ReportService : IReportService
    {
        private readonly IReportRepository _reports;
        private readonly TimeProvider _time;

        public ReportService(IReportRepository reports, TimeProvider time)
        {
            _reports = reports;
            _time = time;
        }

        public async Task<SummaryDto> GetSummaryAsync(Guid userId, DateOnly? month)
        {
            var first = FirstOfMonth(month ?? Today());
            var (total, count) = await _reports.GetTotalAsync(userId, first, LastOfMonth(first));

            var previous = first.AddMonths(-1);
            var (previousTotal, _) = await _reports.GetTotalAsync(userId, previous, LastOfMonth(previous));

            return new SummaryDto
            {
                Month = first,
                TotalSpend = total,
                ExpenseCount = count,
                PreviousMonthTotal = previousTotal,
                ChangePercent = previousTotal == 0
                    ? null
                    : Math.Round((total - previousTotal) / previousTotal * 100m, 1, MidpointRounding.AwayFromZero)
            };
        }

        public async Task<CategoryBreakdownDto> GetCategoryBreakdownAsync(Guid userId, DateOnly? from, DateOnly? to, int? limit = null)
        {
            var (start, end) = Range(from, to);
            var rows = await _reports.GetCategoryTotalsAsync(userId, start, end);
            var grand = rows.Sum(r => r.Total);

            var items = rows
                .OrderByDescending(r => r.Total)
                .ThenBy(r => r.CategoryName)
                .Take(limit ?? int.MaxValue)
                .Select(r => new CategoryBreakdownItemDto
                {
                    CategoryId = r.CategoryId,
                    CategoryName = r.CategoryName,
                    Total = r.Total,
                    Count = r.Count,
                    // Percent of the whole period, even when only the top N rows are returned.
                    Percent = grand == 0 ? 0 : Math.Round(r.Total / grand * 100m, 1, MidpointRounding.AwayFromZero)
                })
                .ToList();

            return new CategoryBreakdownDto { From = start, To = end, TotalSpend = grand, Items = items };
        }

        public Task<List<MonthTotal>> GetTrendAsync(Guid userId, int months)
        {
            var firstMonth = FirstOfMonth(Today()).AddMonths(-(months - 1));
            return _reports.GetMonthlyTotalsAsync(userId, firstMonth, months);
        }

        private (DateOnly From, DateOnly To) Range(DateOnly? from, DateOnly? to)
        {
            if (from is null && to is null)
            {
                var first = FirstOfMonth(Today());
                return (first, LastOfMonth(first));
            }
            // One end missing: from defaults to the start of the month of "to" (or today), to defaults to today.
            var end = to ?? Today();
            var start = from ?? FirstOfMonth(end);
            return (start, end);
        }

        private DateOnly Today() => DateOnly.FromDateTime(_time.GetUtcNow().UtcDateTime);
        private static DateOnly FirstOfMonth(DateOnly d) => new(d.Year, d.Month, 1);
        private static DateOnly LastOfMonth(DateOnly first) => first.AddMonths(1).AddDays(-1);
    }
}
