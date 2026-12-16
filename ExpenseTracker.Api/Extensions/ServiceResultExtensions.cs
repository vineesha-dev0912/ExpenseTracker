using ExpenseTracker.Application.Common;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseTracker.Api.Extensions
{
    public static class ServiceResultExtensions
    {
        /// <summary>Maps a failed use-case result to an RFC 7807 problem response.</summary>
        public static ActionResult ToProblem<T>(this ControllerBase controller, ServiceResult<T> result)
        {
            var (status, title) = result.Status switch
            {
                ResultStatus.NotFound => (404, result.Error),
                ResultStatus.Forbidden => (403, result.Error),
                ResultStatus.Conflict => (409, result.Error),
                ResultStatus.Invalid => (400, result.Error),
                _ => (500, "Unexpected error.")
            };
            return controller.StatusCode(status, new ProblemDetails { Title = title, Status = status });
        }

        public static ActionResult ValidationFailed(this ControllerBase controller, FluentValidation.Results.ValidationResult validation)
        {
            foreach (var error in validation.Errors)
                controller.ModelState.AddModelError(error.PropertyName, error.ErrorMessage);
            return controller.ValidationProblem(controller.ModelState);
        }
    }
}
