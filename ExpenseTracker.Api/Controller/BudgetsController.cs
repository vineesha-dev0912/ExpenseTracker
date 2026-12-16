using ExpenseTracker.Api.Extensions;
using ExpenseTracker.Application.Features.Budgets;
using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseTracker.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
[ProducesResponseType(StatusCodes.Status401Unauthorized)]
public class BudgetsController : ControllerBase
{
    private readonly IBudgetService _service;
    private readonly IValidator<CreateBudgetRequest> _createValidator;
    private readonly IValidator<UpdateBudgetRequest> _updateValidator;

    public BudgetsController(
        IBudgetService service,
        IValidator<CreateBudgetRequest> createValidator,
        IValidator<UpdateBudgetRequest> updateValidator)
    {
        _service = service;
        _createValidator = createValidator;
        _updateValidator = updateValidator;
    }

    /// <summary>Budgets in force for a month (default: this month) against actual spend, with % used and status.</summary>
    [HttpGet]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<ActionResult<BudgetOverviewDto>> GetOverview([FromQuery] DateOnly? month) =>
        Ok(await _service.GetOverviewAsync(User.GetUserId(), month));

    /// <summary>Sets a limit that applies from the given month until a newer budget replaces it.</summary>
    [HttpPost]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<BudgetDto>> Create(CreateBudgetRequest request)
    {
        var validation = await _createValidator.ValidateAsync(request);
        if (!validation.IsValid) return this.ValidationFailed(validation);

        var result = await _service.CreateAsync(User.GetUserId(), request);
        return result.IsSuccess
            ? CreatedAtAction(nameof(GetOverview), new { month = result.Value!.EffectiveMonth }, result.Value)
            : this.ToProblem(result);
    }

    /// <summary>Changes the monthly limit of a budget.</summary>
    [HttpPut("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<BudgetDto>> Update(Guid id, UpdateBudgetRequest request)
    {
        var validation = await _updateValidator.ValidateAsync(request);
        if (!validation.IsValid) return this.ValidationFailed(validation);

        var result = await _service.UpdateAsync(User.GetUserId(), id, request);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblem(result);
    }
}
