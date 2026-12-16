using System.Data;
using Dapper;
using ExpenseTracker.Application.Common.Interfaces;
using ExpenseTracker.Application.Features.Reports;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTracker.Infrastructure.Persistence.Repositories
{
    /// <summary>
    /// Read side (CQRS-flavoured): plain SQL through Dapper on the same connection EF Core uses.
    /// Dapper bypasses EF's query filter, so every query repeats "NOT IsDeleted" and filters by UserId.
    /// </summary>
    public class ReportRepository : IReportRepository
    {
        private readonly AppDbContext _context;

        public ReportRepository(AppDbContext context)
        {
            _context = context;
        }

        public async Task<(decimal Total, int Count)> GetTotalAsync(Guid userId, DateOnly from, DateOnly to)
        {
            const string sql = """
                SELECT COALESCE(SUM("Amount"), 0) AS "Total", COUNT(*)::int AS "Count"
                FROM "Expenses"
                WHERE "UserId" = @UserId AND NOT "IsDeleted" AND "Date" >= @From AND "Date" <= @To
                """;
            var row = await QuerySingleAsync<MonthTotal>(sql, Params(userId, from, to));
            return (row.Total, row.Count);
        }

        public async Task<List<CategoryTotal>> GetCategoryTotalsAsync(Guid userId, DateOnly from, DateOnly to)
        {
            const string sql = """
                SELECT c."Id" AS "CategoryId", c."Name" AS "CategoryName",
                       SUM(e."Amount") AS "Total", COUNT(*)::int AS "Count"
                FROM "Expenses" e
                JOIN "Categories" c ON c."Id" = e."CategoryId"
                WHERE e."UserId" = @UserId AND NOT e."IsDeleted" AND e."Date" >= @From AND e."Date" <= @To
                GROUP BY c."Id", c."Name"
                ORDER BY "Total" DESC, c."Name"
                """;
            var conn = await OpenAsync();
            return (await conn.QueryAsync<CategoryTotal>(sql, Params(userId, from, to))).ToList();
        }

        public async Task<List<MonthTotal>> GetMonthlyTotalsAsync(Guid userId, DateOnly firstMonth, int months)
        {
            // generate_series gives one row per month, so months without expenses show up as 0.
            const string sql = """
                SELECT to_char(m.month_start, 'YYYY-MM') AS "Month",
                       COALESCE(SUM(e."Amount"), 0) AS "Total",
                       COUNT(e."Id")::int AS "Count"
                FROM generate_series(@Start::date, (@Start::date + ((@Months - 1) * interval '1 month'))::date, interval '1 month') AS m(month_start)
                LEFT JOIN "Expenses" e
                       ON e."UserId" = @UserId AND NOT e."IsDeleted"
                      AND e."Date" >= m.month_start::date
                      AND e."Date" <  (m.month_start + interval '1 month')::date
                GROUP BY m.month_start
                ORDER BY m.month_start
                """;
            var p = new DynamicParameters();
            p.Add("UserId", userId);
            p.Add("Start", firstMonth.ToDateTime(TimeOnly.MinValue), DbType.Date);
            p.Add("Months", months);
            var conn = await OpenAsync();
            return (await conn.QueryAsync<MonthTotal>(sql, p)).ToList();
        }

        private static DynamicParameters Params(Guid userId, DateOnly from, DateOnly to)
        {
            var p = new DynamicParameters();
            p.Add("UserId", userId);
            p.Add("From", from.ToDateTime(TimeOnly.MinValue), DbType.Date);
            p.Add("To", to.ToDateTime(TimeOnly.MinValue), DbType.Date);
            return p;
        }

        private async Task<T> QuerySingleAsync<T>(string sql, object parameters)
        {
            var conn = await OpenAsync();
            return await conn.QuerySingleAsync<T>(sql, parameters);
        }

        private async Task<IDbConnection> OpenAsync()
        {
            await _context.Database.OpenConnectionAsync();   // EF closes it when the context is disposed
            return _context.Database.GetDbConnection();
        }
    }
}
