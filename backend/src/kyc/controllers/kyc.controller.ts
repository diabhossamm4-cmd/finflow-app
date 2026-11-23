import { Controller, Get, Post, Body, Req, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse, ApiBody } from '@nestjs/swagger';
import { KycService } from '../services/kyc.service.js';
import { KycSubmitDto } from '../dto/kyc-submit.dto.js';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';

@ApiTags('KYC')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard)
@Controller('kyc')
export class KycController {
  constructor(private readonly kycService: KycService) {}

  /**
   * GET /api/kyc/status
   * Retrieves KYC status, tier, document type, and real-time transaction limit usage.
   */
  @Get('status')
  @ApiOperation({
    summary: 'Get KYC verification status & limits',
    description: 'Retrieves current tier, verification state (NOT_STARTED, PENDING, VERIFIED), and daily/monthly transfer limits across all currencies.'
  })
  @ApiResponse({ status: 200, description: 'KYC status retrieved with tiered limits' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getStatus(@Req() req: any) {
    const userId = req.user?.sub || req.user?.userId;
    if (!userId) {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }
    return this.kycService.getStatus(userId);
  }

  /**
   * POST /api/kyc/submit
   * Submits document verification payload and transitions user to VERIFIED.
   */
  @Post('submit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Submit KYC identity documents',
    description: 'Simulates document verification and upgrades user limits to Tier 2 (Verified).'
  })
  @ApiBody({
    type: KycSubmitDto,
    description: 'Government document verification payload',
    examples: {
      passport: {
        summary: 'Passport Verification Example',
        value: {
          documentType: 'PASSPORT',
          documentNumber: 'P987654321'
        }
      },
      nationalId: {
        summary: 'National ID Verification Example',
        value: {
          documentType: 'NATIONAL_ID',
          documentNumber: 'ID-987654321'
        }
      },
      driversLicense: {
        summary: "Driver's License Verification Example",
        value: {
          documentType: 'DRIVERS_LICENSE',
          documentNumber: 'DL.2026.XYZ'
        }
      }
    }
  })
  @ApiResponse({ status: 200, description: 'KYC submitted successfully and upgraded to VERIFIED' })
  @ApiResponse({ status: 400, description: 'Validation error (invalid document type or document number format)' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async submitKyc(@Body() body: any, @Req() req: any) {
    const userId = req.user?.sub || req.user?.userId;
    if (!userId) {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }
    return this.kycService.submitKyc(userId, body);
  }
}
