export class ApiError extends Error {
    public readonly statusCode: number;
    public readonly errors: string[];
    public readonly successs: false = false;
    

    constructor(
        statusCode: number, 
        message: string = "Something went wrong",
        errors: string[] = []
    ) {
        super(message);
        this.statusCode = statusCode;
        this.errors = errors;
        Object.setPrototypeOf(this, ApiError.prototype);
        Error.captureStackTrace(this, this.constructor);
    }
}