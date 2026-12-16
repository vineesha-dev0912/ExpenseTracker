using FluentValidation;

namespace ExpenseTracker.Application.Features.Expenses
{
    public class CreateExpenseRequestValidator : AbstractValidator<CreateExpenseRequest>
    {
        public CreateExpenseRequestValidator()
        {
            RuleFor(x => x.CategoryId).NotEmpty();
            RuleFor(x => x.Amount)
                .GreaterThan(0).WithMessage("Amount must be greater than 0.")
                .PrecisionScale(16, 2, false).WithMessage("Amount can have at most 2 decimal places.");
            RuleFor(x => x.Date)
                .Must(d => d.Year >= 2000).WithMessage("Date is not valid.");
            RuleFor(x => x.PaymentMethod).IsInEnum();
            RuleFor(x => x.Note).MaximumLength(500);
        }
    }

    public class UpdateExpenseRequestValidator : AbstractValidator<UpdateExpenseRequest>
    {
        public UpdateExpenseRequestValidator()
        {
            Include(new CreateExpenseRequestValidator());
        }
    }

    public class ExpenseQueryValidator : AbstractValidator<ExpenseQuery>
    {
        public const int MaxPageSize = 100;

        public ExpenseQueryValidator()
        {
            RuleFor(x => x.Page).GreaterThanOrEqualTo(1);
            RuleFor(x => x.PageSize).InclusiveBetween(1, MaxPageSize);
            RuleFor(x => x.To).GreaterThanOrEqualTo(x => x.From)
                .When(x => x.From.HasValue && x.To.HasValue)
                .WithMessage("'To' must not be before 'From'.");
            RuleFor(x => x.PaymentMethod).IsInEnum().When(x => x.PaymentMethod.HasValue);
            RuleFor(x => x.Search).MaximumLength(100);
        }
    }
}
