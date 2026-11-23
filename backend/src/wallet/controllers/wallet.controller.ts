import { Controller, Get, Post, Body, Req, UseGuards, Headers } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse, ApiHeader, ApiBody } from '@nestjs/swagger';
import { WalletService } from '../services/wallet.service.js';
import { DepositDto } from '../dto/deposit.dto.js';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';

/**
 * Wallet Controller
 * Routes: GET /api/wallet, POST /api/wallet/deposit
 */
@ApiTags('Wallet')
@ApiBearerAuth('JWT')
@Controller('wallet')
export class WalletController {
  constructor(private readonly walletService: WalletService) {}

  /**
   * Retrieves user wallet and currency balances.
   */
  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'Get multi-currency wallet balance',
    description: 'Returns real-time balances in integer minor units (cents/piasters) and formatted decimals for EGP, USD, EUR, and GBP.'
  })
  @ApiResponse({ status: 200, description: 'Wallet retrieved successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getWallet(@Req() req: any) {
    if (!req.user || !req.user.sub) {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }
    return this.walletService.getWallet(req.user.sub);
  }

  /**
   * Executes atomic deposit into user wallet.
   */
  @Post('deposit')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'Deposit funds into wallet',
    description: 'Credits wallet balance and appends balanced double-entry ledger postings with idempotency guarantee.'
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description: 'Unique UUID / key preventing duplicate transactions upon network retry'
  })
  @ApiBody({
    description: 'Deposit funds payload',
    schema: {
      type: 'object',
      required: ['currency', 'amountCents'],
      properties: {
        currency: {
          type: 'string',
          enum: ['USD', 'EUR', 'EGP', 'GBP'],
          example: 'USD',
          description: 'Supported currency code (USD, EUR, EGP, GBP)'
        },
        amountCents: {
          type: 'string',
          example: '100000',
          description: 'Deposit amount in integer minor units (e.g. 100000 = $1,000.00)'
        }
      }
    }
  })
  @ApiResponse({ status: 201, description: 'Deposit executed successfully' })
  @ApiResponse({ status: 400, description: 'Invalid amount or currency' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async deposit(@Body() body: any, @Req() req: any = {}, @Headers('idempotency-key') headerKey?: string) {
    if (!req.user || !req.user.sub) {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }

    const idempotencyKey =
      headerKey ||
      req.headers?.['idempotency-key'] ||
      req.headers?.['Idempotency-Key'] ||
      body?.idempotencyKey ||
      body?.idempotency_key;

    const payload: DepositDto = {
      ...body,
      currency: body?.currency,
      amountCents: body?.amountCents !== undefined ? body?.amountCents : body?.amount_cents
    };

    return this.walletService.deposit(req.user.sub, payload, idempotencyKey);
  }
}
