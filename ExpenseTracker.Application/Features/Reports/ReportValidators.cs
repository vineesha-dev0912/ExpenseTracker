using FluentValidation;

namespace ExpenseTracker.Application.Features.Reports
{
    public class ReportRangeQueryValidator : AbstractValidator<ReportRangeQuery>
    {
        public const int MaxRangeDays = 366 * 5;

        public ReportRangeQueryValidator()
        {
            RuleFor(x => x.To).GreaterThanOrEqualTo(x => x.From)
                .When(x => x.From.HasValue && x.To.HasValue)
                .WithMessage("'To' must not be before 'From'.");
            RuleFor(x => x).Must(x => x.To!.Value.DayNumber - x.From!.Value.DayNumber < MaxRangeDays)
                .When(x => x.From.HasValue && x.To.HasValue && x.To >= x.From)
                .WithMessage("The date range can be at most 5 years.");
        }
    }

    public class TopCategoriesQueryValidator : AbstractValidator<TopCategoriesQuery>
    {
        public TopCategoriesQueryValidator()
        {
            Include(new ReportRangeQueryValidator());
            RuleFor(x => x.Limit).InclusiveBetween(1, 50);
        }
    }

    public class TrendQueryValidator : AbstractValidator<TrendQuery>
    {
        public const int MaxMonths = 24;

        public TrendQueryValidator()
        {
            RuleFor(x => x.Months).InclusiveBetween(1, MaxMonths);
        }
    }
}
