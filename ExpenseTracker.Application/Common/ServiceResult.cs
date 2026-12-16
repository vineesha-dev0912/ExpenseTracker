namespace ExpenseTracker.Application.Common
{
    public enum ResultStatus { Success, NotFound, Forbidden, Conflict, Invalid }

    /// <summary>Outcome of a use case, so controllers can map it to an HTTP status without business logic.</summary>
    public class ServiceResult<T>
    {
        public ResultStatus Status { get; }
        public T? Value { get; }
        public string? Error { get; }

        private ServiceResult(ResultStatus status, T? value, string? error)
        {
            Status = status; Value = value; Error = error;
        }

        public bool IsSuccess => Status == ResultStatus.Success;

        public static ServiceResult<T> Ok(T value) => new(ResultStatus.Success, value, null);
        public static ServiceResult<T> NotFound(string error) => new(ResultStatus.NotFound, default, error);
        public static ServiceResult<T> Forbidden(string error) => new(ResultStatus.Forbidden, default, error);
        public static ServiceResult<T> Conflict(string error) => new(ResultStatus.Conflict, default, error);
        public static ServiceResult<T> Invalid(string error) => new(ResultStatus.Invalid, default, error);
    }
}
