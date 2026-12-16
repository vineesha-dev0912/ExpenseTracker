namespace ExpenseTracker.Application.Features.Reports
{
    public interface IReportService
    {
        Task<SummaryDto> GetSummaryAsync(Guid userId, DateOnly? month);
        Task<CategoryBreakdownDto> GetCategoryBreakdownAsync(Guid userId, DateOnly? from, DateOnly? to, int? limit = null);
        Task<List<MonthTotal>> GetTrendAsync(Guid userId, int months);
    }
}
