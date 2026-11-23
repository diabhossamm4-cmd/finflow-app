import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus } from '@nestjs/common';
import { LedgerValidationError } from '../../ledger/ledger-validator.js';

@Catch()
export class FinancialHttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse();
    const request = ctx.getRequest();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal Server Error';
    let code = 'INTERNAL_ERROR';
    let details: any = undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res: any = exception.getResponse();
      message = typeof res === 'string' ? res : res.message || message;
      code = res.error || code;
      details = res.details || undefined;
    } else if (exception instanceof LedgerValidationError) {
      status = HttpStatus.UNPROCESSABLE_ENTITY;
      message = exception.message;
      code = 'LEDGER_VALIDATION_FAILED';
      details = exception.details;
    } else if (exception instanceof Error) {
      if ((exception as any).statusCode) {
        status = (exception as any).statusCode;
      }
      if ((exception as any).code) {
        code = (exception as any).code;
      }
      if ((exception as any).details) {
        details = (exception as any).details;
      }
      if (exception.message.startsWith('VALIDATION_ERROR')) {
        code = 'VALIDATION_ERROR';
        message = exception.message;
      } else if (exception.message.includes('INSUFFICIENT_FUNDS')) {
        status = HttpStatus.UNPROCESSABLE_ENTITY;
        message = 'Insufficient funds to execute financial operation';
        code = 'INSUFFICIENT_FUNDS';
      } else if (exception.message.includes('QUOTE_EXPIRED')) {
        status = HttpStatus.GONE;
        message = 'Exchange quote has expired';
        code = 'QUOTE_EXPIRED';
      } else {
        message = exception.message;
      }
    }

    const errorPayload = {
      statusCode: status,
      errorCode: code,
      message,
      timestamp: new Date().toISOString(),
      path: request.url,
      ...(details ? { details } : {})
    };

    response.status(status).json(errorPayload);
  }
}
