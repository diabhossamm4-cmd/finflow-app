import { Injectable, LoggerService } from '@nestjs/common';

@Injectable()
export class StructuredLogger implements LoggerService {
  private context: string = 'FinFlowApp';

  setContext(context: string) {
    this.context = context;
  }

  private formatMessage(level: string, message: any, context?: string, extra?: Record<string, any>) {
    const logObject = {
      timestamp: new Date().toISOString(),
      level,
      context: context || this.context,
      message: typeof message === 'string' ? message : JSON.stringify(message),
      ...extra
    };
    return JSON.stringify(logObject);
  }

  log(message: any, context?: string, extra?: Record<string, any>) {
    console.log(this.formatMessage('INFO', message, context, extra));
  }

  error(message: any, trace?: string, context?: string, extra?: Record<string, any>) {
    console.error(this.formatMessage('ERROR', message, context, { trace, ...extra }));
  }

  warn(message: any, context?: string, extra?: Record<string, any>) {
    console.warn(this.formatMessage('WARN', message, context, extra));
  }

  debug(message: any, context?: string, extra?: Record<string, any>) {
    console.debug(this.formatMessage('DEBUG', message, context, extra));
  }
}
