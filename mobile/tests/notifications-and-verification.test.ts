import test from 'node:test';
import assert from 'node:assert/strict';
import { NotificationsApi } from '../src/services/api/notifications.api.js';
import { EmailVerificationApi } from '../src/services/api/email-verification.api.js';
import { apiClient } from '../src/services/api/client.js';

test('Notifications API: listNotifications calls GET /api/notifications with params and returns payload', async () => {
  const originalGet = apiClient.get;
  let interceptedUrl = '';
  let interceptedConfig: any = null;

  apiClient.get = async (url, config) => {
    interceptedUrl = url;
    interceptedConfig = config;
    return {
      data: {
        notifications: [
          {
            id: 'notif-1',
            type: 'TRANSACTION',
            title: 'Deposit Credited',
            message: 'Your account was credited with 100.00 USD.',
            read: false,
            createdAt: '2026-11-28T02:00:00.000Z'
          }
        ],
        unreadCount: 1,
        pagination: {
          total: 1,
          limit: 20,
          offset: 0,
          hasMore: false
        }
      }
    };
  };

  try {
    const result = await NotificationsApi.listNotifications({ limit: 10, offset: 0 });
    assert.equal(interceptedUrl, '/api/notifications');
    assert.deepEqual(interceptedConfig?.params, { limit: 10, offset: 0 });
    assert.equal(result.notifications.length, 1);
    assert.equal(result.unreadCount, 1);
    assert.equal(result.notifications[0].title, 'Deposit Credited');
  } finally {
    apiClient.get = originalGet;
  }
});

test('Notifications API: markAsRead calls PATCH /api/notifications/:id/read and returns success', async () => {
  const originalPatch = apiClient.patch;
  let interceptedUrl = '';

  apiClient.patch = async (url) => {
    interceptedUrl = url;
    return {
      data: {
        success: true
      }
    };
  };

  try {
    const result = await NotificationsApi.markAsRead('notif-123');
    assert.equal(interceptedUrl, '/api/notifications/notif-123/read');
    assert.equal(result.success, true);
  } finally {
    apiClient.patch = originalPatch;
  }
});

test('Notifications API: markAllAsRead calls POST /api/notifications/read-all and returns updated count', async () => {
  const originalPost = apiClient.post;
  let interceptedUrl = '';

  apiClient.post = async (url) => {
    interceptedUrl = url;
    return {
      data: {
        success: true,
        updatedCount: 3
      }
    };
  };

  try {
    const result = await NotificationsApi.markAllAsRead();
    assert.equal(interceptedUrl, '/api/notifications/read-all');
    assert.equal(result.success, true);
    assert.equal(result.updatedCount, 3);
  } finally {
    apiClient.post = originalPost;
  }
});

test('Email Verification API: requestVerification calls POST /api/auth/verify/request', async () => {
  const originalPost = apiClient.post;
  let interceptedUrl = '';

  apiClient.post = async (url) => {
    interceptedUrl = url;
    return {
      data: {
        message: 'Verification challenge dispatched',
        expiresInSeconds: 900
      }
    };
  };

  try {
    const result = await EmailVerificationApi.requestVerification();
    assert.equal(interceptedUrl, '/api/auth/verify/request');
    assert.equal(result.expiresInSeconds, 900);
  } finally {
    apiClient.post = originalPost;
  }
});

test('Email Verification API: verifyEmail calls POST /api/auth/verify with code payload', async () => {
  const originalPost = apiClient.post;
  let interceptedUrl = '';
  let interceptedBody: any = null;

  apiClient.post = async (url, body) => {
    interceptedUrl = url;
    interceptedBody = body;
    return {
      data: {
        message: 'Email successfully verified',
        emailVerified: true
      }
    };
  };

  try {
    const result = await EmailVerificationApi.verifyEmail('654321');
    assert.equal(interceptedUrl, '/api/auth/verify');
    assert.deepEqual(interceptedBody, { code: '654321' });
    assert.equal(result.emailVerified, true);
  } finally {
    apiClient.post = originalPost;
  }
});
