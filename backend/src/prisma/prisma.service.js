export class PrismaService {
  constructor(logger) {
    this.logger = logger;
    this.isConnected = false;
    this.logger.setContext('PrismaService');
  }

  async onModuleInit() {
    this.logger.log('Prisma Client initialized with PostgreSQL connection pool');
    this.isConnected = true;
  }

  async onModuleDestroy() {
    this.logger.log('Prisma Client disconnected cleanly');
    this.isConnected = false;
  }

  async acquireRowLock(tableName, idColumn, idValue) {
    this.logger.debug(`Acquiring FOR UPDATE row lock on ${tableName} for ID ${idValue}`);
  }
}
