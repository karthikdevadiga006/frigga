import { AppError } from '../utils/AppError.js';

export function validate(schema, target = 'body') {
  return (req, _res, next) => {
    const result = schema.safeParse(req[target]);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      return next(new AppError(400, 'VALIDATION_ERROR', 'Validation failed', details));
    }

    if (target === 'query') {
      req.validatedQuery = result.data;
    } else if (target === 'params') {
      req.validatedParams = result.data;
    } else {
      req.body = result.data;
    }

    return next();
  };
}
