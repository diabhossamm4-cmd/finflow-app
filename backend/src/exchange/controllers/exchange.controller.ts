import { Controller, Get, Post, Body, Req, UseGuards, Headers } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse, ApiHeader, ApiBody } from '@nestjs/swagger';
import { ExchangeService } from '../services/exchange.service.js';
import { ExchangeQuoteDto } from '../dto/exchange-quote.dto.js';
import { ExecuteExchangeDto } from '../dto/execute-exchange.dto.js';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';

/**
 * Exchange Controller
 * Routes: GET /api/exchange/rates, POST /api/exchange/quote, POST /api/exchange
 */
@ApiTags('Exchange')
@Controller('exchange')
export class ExchangeController {
  constructor(private readonly exchangeService: ExchangeService) {}

  /**
   * Retrieves mid-market exchange rates.
   */
  @Get('rates')
  @ApiOperation({
    summary: 'Get live exchange rates',
    description: 'Returns real-time mid-market currency exchange rates across supported currencies (USD, EUR, EGP, GBP).'
  })
  @ApiResponse({ status: 200, description: 'Exchange rates retrieved' })
  async getRates() {
    return this.exchangeService.getRates();
  }

  /**
   * Creates a deterministic 60-second exchange quote.
   */
  @Post('quote')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @ApiOperation({
    summary: 'Request exchange rate quote',
    description: 'Generates a locked-in currency exchange quote valid for 60 seconds with transparent fee calculation.'
  })
  @ApiBody({
    description: 'Exchange quote request payload',
    schema: {
      type: 'object',
      required: ['fromCurrency', 'toCurrency', 'sourceAmountCents'],
      properties: {
        fromCurrency: {
          type: 'string',
          enum: ['USD', 'EUR', 'EGP', 'GBP'],
          example: 'USD',
          description: 'Source currency code to exchange from (USD, EUR, EGP, GBP)'
        },
        toCurrency: {
          type: 'string',
          enum: ['USD', 'EUR', 'EGP', 'GBP'],
          example: 'EUR',
          description: 'Target currency code to exchange to (USD, EUR, EGP, GBP)'
        },
        sourceAmountCents: {
          type: 'string',
          example: '50000',
          description: 'Source amount in positive integer minor units (e.g. 50000 = 500.00 USD)'
        }
      }
    }
  })
  @ApiResponse({ status: 201, description: 'Quote created successfully' })
  @ApiResponse({ status: 400, description: 'Validation failed' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async createQuote(@Body() body: any, @Req() req: any = {}) {
    if (!req.user || !req.user.sub) {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }

    const payload: ExchangeQuoteDto = {
      ...body,
      fromCurrency: body?.fromCurrency || body?.from_currency,
      toCurrency: body?.toCurrency || body?.to_currency,
      sourceAmountCents: body?.sourceAmountCents !== undefined ? body?.sourceAmountCents : (body?.source_amount_cents !== undefined ? body?.source_amount_cents : body?.amount)
    };

    return this.exchangeService.createQuote(req.user.sub, payload);
  }

  /**
   * Executes atomic exchange transaction against quote.
   */
  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @ApiOperation({
    summary: 'Execute currency exchange',
    description: 'Atomically debits source currency and credits target currency using an active, valid quote with idempotency safety.'
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description: 'Unique key preventing double exchange execution upon retries'
  })
  @ApiBody({
    description: 'Execute exchange request payload',
    schema: {
      type: 'object',
      required: ['quoteId'],
      properties: {
        quoteId: {
          type: 'string',
          format: 'uuid',
          example: 'a0b1c2d3-e4f5-4a5b-8c9d-0e1f2a3b4c5d',
          description: 'Active quote UUID returned from POST /api/exchange/quote (valid for 60 seconds)'
        }
      }
    }
  })
  @ApiResponse({ status: 200, description: 'Exchange completed successfully' })
  @ApiResponse({ status: 400, description: 'Quote expired, invalid quoteId, or insufficient balance' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async executeExchange(
    @Body() body: any,
    @Req() req: any = {},
    @Headers('idempotency-key') headerKey?: string
  ) {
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

    const payload: ExecuteExchangeDto = {
      ...body,
      quoteId: body?.quoteId || body?.quote_id
    };

    return this.exchangeService.executeExchange(req.user.sub, payload, idempotencyKey);
  }
}
