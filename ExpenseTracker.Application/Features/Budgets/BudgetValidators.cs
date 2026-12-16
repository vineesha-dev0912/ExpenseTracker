using FluentValidation;

namespace ExpenseTracker.Application.Features.Budgets
{
    public class CreateBudgetRequestValidator : AbstractValidator<CreateBudgetRequest>
    {
        public CreateBudgetRequestValidator()
        {
            RuleFor(x => x.CategoryId).NotEmpty();
            RuleFor(x => x.MonthlyLimit)
                .GreaterThan(0).WithMessage("The limit must be greater than 0.")
                .PrecisionScale(16, 2, false).WithMessage("The limit can have at most 2 decimal places.");
            RuleFor(x => x.EffectiveMonth).Must(d => d.Year >= 2000).WithMessage("Month is not valid.");
        }
    }

    public class UpdateBudgetRequestValidator : AbstractValidator<UpdateBudgetRequest>
    {
        public UpdateBudgetRequestValidator()
        {
            RuleFor(x => x.MonthlyLimit)
                .GreaterThan(0).WithMessage("The limit must be greater than 0.")
                .PrecisionScale(16, 2, false).WithMessage("The limit can have at most 2 decimal places.");
        }
    }
}
