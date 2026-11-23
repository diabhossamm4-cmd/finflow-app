export class StructuredLogger {
  constructor() {
    this.context = 'FinFlowApp';
  }

  setContext(context) {
    this.context = context;
  }

  formatMessage(level, message, context, extra) {
    const logObject = {
      timestamp: new Date().toISOString(),
      level,
      context: context || this.context,
      message: typeof message === 'string' ? message : JSON.stringify(message),
      ...extra
    };
    return JSON.stringify(logObject);
  }

  log(message, context, extra) {
    console.log(this.formatMessage('INFO', message, context, extra));
  }

  error(message, trace, context, extra) {
    console.error(this.formatMessage('ERROR', message, context, { trace, ...extra }));
  }

  warn(message, context, extra) {
    console.warn(this.formatMessage('WARN', message, context, extra));
  }

  debug(message, context, extra) {
    console.debug(this.formatMessage('DEBUG', message, context, extra));
  }
}
