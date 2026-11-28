import { Controller, Get, Patch, Post, Param, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse, ApiQuery, ApiParam } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import { NotificationsService } from '../services/notifications.service.js';

@ApiTags('Notifications')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({
    summary: 'List user notifications',
    description: 'Returns paginated user notifications with total unread count.'
  })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Notifications returned' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async list(
    @Req() req: any = {},
    @Query('limit') limit?: string,
    @Query('offset') offset?: string
  ) {
    if (!req.user || (!req.user.sub && !req.user.userId)) {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }
    const userId = req.user.sub || req.user.userId;

    return this.notificationsService.listNotifications(
      userId,
      limit ? parseInt(limit, 10) : 50,
      offset ? parseInt(offset, 10) : 0
    );
  }

  @Patch(':id/read')
  @ApiOperation({
    summary: 'Mark notification as read',
    description: 'Updates read status for a specific notification strictly owned by the user.'
  })
  @ApiParam({ name: 'id', description: 'Notification UUID' })
  @ApiResponse({ status: 200, description: 'Marked as read' })
  @ApiResponse({ status: 404, description: 'Notification not found' })
  async markRead(@Param('id') id: string, @Req() req: any = {}) {
    if (!req.user || (!req.user.sub && !req.user.userId)) {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }
    const userId = req.user.sub || req.user.userId;

    return this.notificationsService.markAsRead(userId, id);
  }

  @Post('read-all')
  @ApiOperation({
    summary: 'Mark all notifications as read',
    description: 'Sets read status to true for all unread notifications of the user.'
  })
  @ApiResponse({ status: 200, description: 'All marked as read' })
  async markAllRead(@Req() req: any = {}) {
    if (!req.user || (!req.user.sub && !req.user.userId)) {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }
    const userId = req.user.sub || req.user.userId;

    return this.notificationsService.markAllAsRead(userId);
  }
}
