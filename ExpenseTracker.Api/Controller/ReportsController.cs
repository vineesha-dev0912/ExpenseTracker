using ExpenseTracker.Api.Extensions;
using ExpenseTracker.Application.Features.Reports;
using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseTracker.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
[ProducesResponseType(StatusCodes.Status401Unauthorized)]
public class ReportsController : ControllerBase
{
    private readonly IReportService _service;
    private readonly IValidator<ReportRangeQuery> _rangeValidator;
    private readonly IValidator<TopCategoriesQuery> _topValidator;
    private readonly IValidator<TrendQuery> _trendValidator;

    public ReportsController(
        IReportService service,
        IValidator<ReportRangeQuery> rangeValidator,
        IValidator<TopCategoriesQuery> topValidator,
        IValidator<TrendQuery> trendValidator)
    {
        _service = service;
        _rangeValidator = rangeValidator;
        _topValidator = topValidator;
        _trendValidator = trendValidator;
    }

    /// <summary>Total spend for a month (default: this month) compared with the month before.</summary>
    [HttpGet("summary")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<ActionResult<SummaryDto>> Summary([FromQuery] SummaryQuery query) =>
        Ok(await _service.GetSummaryAsync(User.GetUserId(), query.Month));

    /// <summary>Spend per category with each category's share of the total (for the donut chart).</summary>
    [HttpGet("category-breakdown")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<CategoryBreakdownDto>> CategoryBreakdown([FromQuery] ReportRangeQuery query)
    {
        var validation = await _rangeValidator.ValidateAsync(query);
        if (!validation.IsValid) return this.ValidationFailed(validation);

        return Ok(await _service.GetCategoryBreakdownAsync(User.GetUserId(), query.From, query.To));
    }

    /// <summary>The categories with the highest spend in the period (default: top 5).</summary>
    [HttpGet("top-categories")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<CategoryBreakdownDto>> TopCategories([FromQuery] TopCategoriesQuery query)
    {
        var validation = await _topValidator.ValidateAsync(query);
        if (!validation.IsValid) return this.ValidationFailed(validation);

        return Ok(await _service.GetCategoryBreakdownAsync(User.GetUserId(), query.From, query.To, query.Limit));
    }

    /// <summary>Monthly totals for the last N months, ending with this month. Months without spend show 0.</summary>
    [HttpGet("trend")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<List<MonthTotal>>> Trend([FromQuery] TrendQuery query)
    {
        var validation = await _trendValidator.ValidateAsync(query);
        if (!validation.IsValid) return this.ValidationFailed(validation);

        return Ok(await _service.GetTrendAsync(User.GetUserId(), query.Months));
    }
}
