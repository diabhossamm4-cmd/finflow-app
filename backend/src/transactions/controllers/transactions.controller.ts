import { Controller, Get, Param, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse, ApiQuery, ApiParam } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import { TransactionsService } from '../services/transactions.service.js';

@ApiTags('Transactions')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard)
@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Get()
  @ApiOperation({
    summary: 'List unified user transactions',
    description: 'Returns chronological history of deposits, exchanges, and transfers with pagination and filtering.'
  })
  @ApiQuery({ name: 'type', required: false, enum: ['DEPOSIT', 'EXCHANGE', 'TRANSFER', 'TRANSFER_OUT', 'TRANSFER_IN'] })
  @ApiQuery({ name: 'direction', required: false, enum: ['INCOMING', 'OUTGOING'] })
  @ApiQuery({ name: 'currency', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, enum: ['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED', 'REVERSED'] })
  @ApiQuery({ name: 'from', required: false, type: String })
  @ApiQuery({ name: 'to', required: false, type: String })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Paginated transactions list' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async list(
    @Req() req: any = {},
    @Query('type') typeOrQuery?: any,
    @Query('direction') directionArg?: string,
    @Query('currency') currencyArg?: string,
    @Query('status') statusArg?: string,
    @Query('from') fromArg?: string,
    @Query('to') toArg?: string,
    @Query('limit') limitArg?: string,
    @Query('offset') offsetArg?: string
  ) {
    if (!req.user || (!req.user.sub && !req.user.userId)) {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }
    const userId = req.user.sub || req.user.userId;

    const isQueryObj = typeof typeOrQuery === 'object' && typeOrQuery !== null;
    const type = isQueryObj ? typeOrQuery.type : typeOrQuery;
    const direction = isQueryObj ? typeOrQuery.direction : directionArg;
    const currency = isQueryObj ? typeOrQuery.currency : currencyArg;
    const status = isQueryObj ? typeOrQuery.status : statusArg;
    const from = isQueryObj ? typeOrQuery.from : fromArg;
    const to = isQueryObj ? typeOrQuery.to : toArg;
    const limit = isQueryObj ? typeOrQuery.limit : limitArg;
    const offset = isQueryObj ? typeOrQuery.offset : offsetArg;

    return this.transactionsService.listTransactions(userId, {
      type: typeof type === 'string' ? type : undefined,
      direction: typeof direction === 'string' ? direction : undefined,
      currency: typeof currency === 'string' ? currency : undefined,
      status: typeof status === 'string' ? status : undefined,
      from: typeof from === 'string' ? from : undefined,
      to: typeof to === 'string' ? to : undefined,
      limit: limit ? parseInt(String(limit), 10) : undefined,
      offset: offset ? parseInt(String(offset), 10) : undefined
    });
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get transaction details by ID',
    description: 'Returns single unified transaction details strictly enforcing ownership access control.'
  })
  @ApiParam({ name: 'id', description: 'Transaction UUID' })
  @ApiResponse({ status: 200, description: 'Transaction details returned' })
  @ApiResponse({ status: 404, description: 'Transaction not found' })
  async getById(@Param('id') id: string, @Req() req: any = {}) {
    if (!req.user || (!req.user.sub && !req.user.userId)) {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }
    const userId = req.user.sub || req.user.userId;

    return this.transactionsService.getTransactionById(userId, id);
  }
}
