import { Router } from 'express';
import {
  getOAuthUrl,
  handleOAuthCallback,
  handleOAuthCallbackGet,
  connectAccount,
  getUserAccounts,
  disconnectAccount,
  getUserProfile,
  updateUserPlan,
  updateUserRole,
  register,
  login,
  refreshAccessToken,
  getMe,
  updateUserProfile,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  getPublicPlatformStatus,
  getEngagementSettings,
  saveEngagementSettings,
} from '../controllers/authController.js';
import { validate } from '../middlewares/validate.js';
import { connectAccountSchema } from '../validations/authValidation.js';
import { authenticateJwt } from '../middlewares/auth.js';
import { restrictToSuperAdmin } from '../middlewares/rbac.js';
import { authLimiter } from '../middlewares/rateLimiter.js';

const router = Router();

/**
 * GET /api/auth/platform-status - Public platform status matrix
 */
router.get('/platform-status', getPublicPlatformStatus);

/**
 * GET /api/auth/url - Get OAuth Authorization Link
 */
router.get('/url', authenticateJwt, getOAuthUrl);

/**
 * GET /api/auth/callback - OAuth Redirect Handler from LinkedIn / Social Providers
 */
router.get('/callback', handleOAuthCallbackGet);
router.get('/callback/x', handleOAuthCallbackGet);
router.get('/callback/facebook', handleOAuthCallbackGet);

/**
 * POST /api/auth/callback - OAuth Token Code Exchange Callback
 */
router.post('/callback', handleOAuthCallback);

/**
 * POST /api/auth/refresh - Refresh short-lived JWT access token
 */
router.post('/refresh', refreshAccessToken);

/**
 * POST /api/auth/connect - Connect or Link Social Media Account
 */
router.post('/connect', authenticateJwt, validate(connectAccountSchema), connectAccount);

/**
 * GET /api/auth/accounts - List Connected Social Accounts
 */
router.get('/accounts', authenticateJwt, getUserAccounts);

/**
 * DELETE /api/auth/accounts/:id - Disconnect Social Account
 */
router.delete('/accounts/:id', authenticateJwt, disconnectAccount);

/**
 * GET /api/auth/user/:id - Get User Profile (aiCredits, plan)
 */
router.get('/user/:id', authenticateJwt, getUserProfile);

/**
 * PATCH /api/auth/user/:id/plan - Upgrade/Downgrade User Subscription Plan (Super Admin only)
 */
router.patch('/user/:id/plan', authenticateJwt, restrictToSuperAdmin, updateUserPlan);

/**
 * PATCH /api/auth/user/:id/role - Update User Role (Super Admin only)
 */
router.patch('/user/:id/role', authenticateJwt, restrictToSuperAdmin, updateUserRole);

/**
 * POST /api/auth/register - Register a new user
 */
router.post('/register', authLimiter, register);

/**
 * POST /api/auth/login - User login authentication
 */
router.post('/login', authLimiter, login);

/**
 * GET /api/auth/me - Get active logged-in user profile details
 */
router.get('/me', authenticateJwt, getMe);

/**
 * PATCH /api/auth/me - Update profile (Avatar, Phone, Bio, Date of Birth)
 */
router.patch('/me', authenticateJwt, updateUserProfile);
router.patch('/profile', authenticateJwt, updateUserProfile);

/**
 * GET / PUT /api/auth/engagement-settings - Persisted Engagement Studio rules
 */
router.get('/engagement-settings', authenticateJwt, getEngagementSettings);
router.put('/engagement-settings', authenticateJwt, saveEngagementSettings);

/**
 * GET /api/auth/verify-email - User email verification handler
 */
router.get('/verify-email', verifyEmail);

/**
 * POST /api/auth/resend-verification - Resend fresh verification email
 */
router.post('/resend-verification', authLimiter, resendVerification);

/**
 * POST /api/auth/forgot-password - Send single-use password reset link via email
 */
router.post('/forgot-password', authLimiter, forgotPassword);

/**
 * POST /api/auth/reset-password - Complete password reset using token
 */
router.post('/reset-password', authLimiter, resetPassword);

export default router;
