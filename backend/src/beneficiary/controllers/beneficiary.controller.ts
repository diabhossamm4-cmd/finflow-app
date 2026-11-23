import { Controller, Get, Post, Patch, Delete, Body, Req, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse, ApiParam, ApiBody } from '@nestjs/swagger';
import { BeneficiaryService } from '../services/beneficiary.service.js';
import { CreateBeneficiaryDto } from '../dto/create-beneficiary.dto.js';
import { UpdateBeneficiaryDto } from '../dto/update-beneficiary.dto.js';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';

/**
 * Beneficiary Controller
 * Handles authenticated CRUD endpoints for user beneficiaries:
 * GET /api/beneficiaries
 * POST /api/beneficiaries
 * GET /api/beneficiaries/:id
 * PATCH /api/beneficiaries/:id
 * DELETE /api/beneficiaries/:id
 */
@ApiTags('Beneficiary')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard)
@Controller('beneficiaries')
export class BeneficiaryController {
  constructor(private readonly beneficiaryService: BeneficiaryService) {}

  /**
   * Lists all active beneficiaries for the authenticated user.
   */
  @Get()
  @ApiOperation({
    summary: 'List user beneficiaries',
    description: 'Retrieves all active bank and internal wallet transfer recipients for the authenticated user.'
  })
  @ApiResponse({ status: 200, description: 'Beneficiaries list returned' })
  async list(@Req() req: any) {
    if (!req.user || (!req.user.sub && !req.user.userId)) {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }
    const userId = req.user.sub || req.user.userId;
    return this.beneficiaryService.listBeneficiaries(userId);
  }

  /**
   * Retrieves a single beneficiary by ID, strictly enforcing user ownership.
   */
  @Get(':id')
  @ApiOperation({ summary: 'Get beneficiary by ID' })
  @ApiParam({ name: 'id', description: 'Beneficiary UUID' })
  @ApiResponse({ status: 200, description: 'Beneficiary details' })
  @ApiResponse({ status: 404, description: 'Beneficiary not found' })
  async getById(@Param('id') id: string, @Req() req: any) {
    if (!req.user || (!req.user.sub && !req.user.userId)) {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }
    const userId = req.user.sub || req.user.userId;
    return this.beneficiaryService.getBeneficiaryById(userId, id);
  }

  /**
   * Creates a new beneficiary for the authenticated user.
   */
  @Post()
  @ApiOperation({
    summary: 'Create beneficiary',
    description: 'Registers a recipient (Bank account or Internal wallet) for recurring money transfers.'
  })
  @ApiBody({
    type: CreateBeneficiaryDto,
    description: 'Beneficiary registration payload (Bank account or Internal wallet recipient)',
    examples: {
      bank: {
        summary: 'Bank Beneficiary Example',
        value: {
          name: 'Jane Doe Bank',
          type: 'BANK',
          accountIdentifier: 'US880001000200030004',
          currency: 'USD',
          bankName: 'JPMorgan Chase',
          country: 'USA'
        }
      },
      internal: {
        summary: 'Internal Peer Beneficiary Example',
        value: {
          name: 'Internal Peer',
          type: 'INTERNAL',
          accountIdentifier: 'bob@finflow.local',
          currency: 'USD'
        }
      }
    }
  })
  @ApiResponse({ status: 201, description: 'Beneficiary created' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  async create(@Body() body: any, @Req() req: any) {
    if (!req.user || (!req.user.sub && !req.user.userId)) {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }
    const userId = req.user.sub || req.user.userId;
    return this.beneficiaryService.createBeneficiary(userId, body);
  }

  /**
   * Updates mutable fields of an authenticated user's beneficiary.
   */
  @Patch(':id')
  @ApiOperation({ summary: 'Update beneficiary details' })
  @ApiParam({ name: 'id', description: 'Beneficiary UUID' })
  @ApiBody({
    type: UpdateBeneficiaryDto,
    description: 'Beneficiary update payload (mutable fields: name, bankName, country, status)',
    examples: {
      default: {
        summary: 'Update beneficiary details',
        value: {
          name: 'Jane Doe Updated Bank',
          bankName: 'Chase Manhattan',
          country: 'USA',
          status: 'ACTIVE'
        }
      }
    }
  })
  @ApiResponse({ status: 200, description: 'Beneficiary updated' })
  @ApiResponse({ status: 400, description: 'Validation error or immutable field modification attempt' })
  @ApiResponse({ status: 404, description: 'Beneficiary not found' })
  async update(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    if (!req.user || (!req.user.sub && !req.user.userId)) {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }
    const userId = req.user.sub || req.user.userId;
    return this.beneficiaryService.updateBeneficiary(userId, id, body);
  }

  /**
   * Soft deletes (deactivates) an authenticated user's beneficiary.
   */
  @Delete(':id')
  @ApiOperation({ summary: 'Delete beneficiary' })
  @ApiParam({ name: 'id', description: 'Beneficiary UUID' })
  @ApiResponse({ status: 200, description: 'Beneficiary deactivated' })
  async delete(@Param('id') id: string, @Req() req: any) {
    if (!req.user || (!req.user.sub && !req.user.userId)) {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }
    const userId = req.user.sub || req.user.userId;
    return this.beneficiaryService.deleteBeneficiary(userId, id);
  }
}
