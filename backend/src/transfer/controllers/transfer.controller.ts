import { Controller, Get, Post, Body, Req, Param, Query, UseGuards, Headers } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse, ApiHeader, ApiQuery, ApiParam, ApiBody } from '@nestjs/swagger';
import { TransferService } from '../services/transfer.service.js';
import { CreateTransferDto } from '../dto/create-transfer.dto.js';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';

/**
 * Transfer Controller
 * Handles authenticated money transfers and history:
 * POST /api/transfers
 * GET /api/transfers
 * GET /api/transfers/:id
 */
@ApiTags('Transfer')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard)
@Controller('transfers')
export class TransferController {
  constructor(private readonly transferService: TransferService) {}

  /**
   * Executes atomic money transfer with idempotency protection and PIN verification.
   */
  @Post()
  @ApiOperation({
    summary: 'Send money transfer',
    description: 'Executes an atomic transfer to a beneficiary or peer wallet with PIN authorization and zero duplicate guarantee.'
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description: 'Unique key preventing double payment on retried requests (e.g. UUID v4)'
  })
  @ApiBody({
    type: CreateTransferDto,
    description: 'Transfer creation payload with recipient beneficiary, amount, and authorization PIN',
    examples: {
      default: {
        summary: 'Transfer to beneficiary',
        value: {
          beneficiaryId: 'c200e542-2574-4b20-8aed-6b3672fdb183',
          currency: 'USD',
          amountCents: '10000',
          pin: '1234',
          reference: 'Dinner Split'
        }
      }
    }
  })
  @ApiResponse({ status: 201, description: 'Transfer executed successfully' })
  @ApiResponse({ status: 400, description: 'Invalid PIN or insufficient funds' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async transfer(
    @Body() body: any,
    @Req() req: any = {},
    @Headers('idempotency-key') headerKey?: string
  ) {
    if (!req.user || (!req.user.sub && !req.user.userId)) {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }

    const userId = req.user.sub || req.user.userId;

    const idempotencyKey =
      headerKey ||
      req.headers?.['idempotency-key'] ||
      req.headers?.['Idempotency-Key'] ||
      body?.idempotencyKey ||
      body?.idempotency_key;

    return this.transferService.executeTransfer(userId, body, idempotencyKey);
  }

  /**
   * Retrieves transfer history for the authenticated user.
   */
  @Get()
  @ApiOperation({
    summary: 'List user transfers',
    description: 'Returns historical transfer list for the authenticated user.'
  })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Transfers retrieved' })
  async list(@Req() req: any = {}, @Query('limit') qLimit?: string, @Query('offset') qOffset?: string) {
    if (!req.user || (!req.user.sub && !req.user.userId)) {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }

    const userId = req.user.sub || req.user.userId;

    const limit = qLimit ? parseInt(qLimit, 10) : req.query?.limit ? parseInt(req.query.limit, 10) : 50;
    const offset = qOffset ? parseInt(qOffset, 10) : req.query?.offset ? parseInt(req.query.offset, 10) : 0;

    return this.transferService.listTransfers(userId, limit, offset);
  }

  /**
   * Retrieves a single transfer by ID, strictly enforcing user ownership.
   */
  @Get(':id')
  @ApiOperation({
    summary: 'Get transfer details by ID',
    description: 'Returns single transfer transaction details enforcing ownership access control.'
  })
  @ApiParam({ name: 'id', description: 'Transfer UUID' })
  @ApiResponse({ status: 200, description: 'Transfer details returned' })
  @ApiResponse({ status: 404, description: 'Transfer not found' })
  async getById(@Param('id') id: string, @Req() req: any = {}) {
    if (!req.user || (!req.user.sub && !req.user.userId)) {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }

    const userId = req.user.sub || req.user.userId;

    return this.transferService.getTransferById(userId, id);
  }
}
