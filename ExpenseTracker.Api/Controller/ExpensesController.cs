using ExpenseTracker.Api.Extensions;
using ExpenseTracker.Application.Common;
using ExpenseTracker.Application.Features.Expenses;
using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseTracker.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public class ExpensesController : ControllerBase
{
    private readonly IExpenseService _service;
    private readonly IValidator<CreateExpenseRequest> _createValidator;
    private readonly IValidator<UpdateExpenseRequest> _updateValidator;
    private readonly IValidator<ExpenseQuery> _queryValidator;

    public ExpensesController(
        IExpenseService service,
        IValidator<CreateExpenseRequest> createValidator,
        IValidator<UpdateExpenseRequest> updateValidator,
        IValidator<ExpenseQuery> queryValidator)
    {
        _service = service;
        _createValidator = createValidator;
        _updateValidator = updateValidator;
        _queryValidator = queryValidator;
    }

    /// <summary>Paginated list. Filters: categoryId, from, to, paymentMethod, search (note keyword).</summary>
    [HttpGet]
    public async Task<ActionResult<PagedResult<ExpenseDto>>> GetAll([FromQuery] ExpenseQuery query)
    {
        var validation = await _queryValidator.ValidateAsync(query);
        if (!validation.IsValid) return this.ValidationFailed(validation);

        return Ok(await _service.GetPagedAsync(User.GetUserId(), query));
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ExpenseDto>> GetById(Guid id)
    {
        var result = await _service.GetByIdAsync(User.GetUserId(), id);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblem(result);
    }

    [HttpPost]
    public async Task<ActionResult<ExpenseDto>> Create(CreateExpenseRequest request)
    {
        var validation = await _createValidator.ValidateAsync(request);
        if (!validation.IsValid) return this.ValidationFailed(validation);

        var result = await _service.CreateAsync(User.GetUserId(), request);
        return result.IsSuccess
            ? CreatedAtAction(nameof(GetById), new { id = result.Value!.Id }, result.Value)
            : this.ToProblem(result);
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ExpenseDto>> Update(Guid id, UpdateExpenseRequest request)
    {
        var validation = await _updateValidator.ValidateAsync(request);
        if (!validation.IsValid) return this.ValidationFailed(validation);

        var result = await _service.UpdateAsync(User.GetUserId(), id, request);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblem(result);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        var result = await _service.DeleteAsync(User.GetUserId(), id);
        return result.IsSuccess ? NoContent() : this.ToProblem(result);
    }
}
