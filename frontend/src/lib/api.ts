import axios from 'axios';
import type { PlatformId } from '@/config/platforms';
import { toast } from '@/components/Toast';

// Dynamic API URL: In localhost development, route to backend port 5000; in production use origin
const getApiUrl = (): string => {
  if (typeof window !== 'undefined') {
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      return process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
    }
    return process.env.NEXT_PUBLIC_API_URL || window.location.origin || '';
  }
  if (process.env.NEXT_PUBLIC_API_URL && process.env.NEXT_PUBLIC_API_URL.trim() !== '') {
    const raw = process.env.NEXT_PUBLIC_API_URL.replace(/['",]/g, '').trim();
    return raw.startsWith('http://') || raw.startsWith('https://') ? raw : `https://${raw}`;
  }
  return process.env.INTERNAL_API_URL || 'http://127.0.0.1:5000';
};

export const API_URL = getApiUrl();

export const apiClient = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Automatically inject JWT bearer token from localStorage on every request
apiClient.interceptors.request.use(
  (config) => {
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('auth_token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (error: unknown) => void;
}> = [];

const processQueue = (error: unknown, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else if (token) {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

export const isPublicPath = (pathname?: string | null): boolean => {
  if (!pathname) return true;
  const clean = (pathname.split('?')[0].replace(/\/+$/, '') || '/').toLowerCase();
  const publicRoutes = ['/', '/login', '/signup', '/privacy', '/terms', '/data-deletion', '/docs'];
  return publicRoutes.includes(clean);
};

let isRedirectingToLogin = false;

// Response interceptor: automatically refresh short-lived 5-min access token on 401 errors seamlessly without page reload
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/api/auth/login') &&
      !originalRequest.url?.includes('/api/auth/refresh')
    ) {
      originalRequest._retry = true;

      // If another request is already refreshing the token, queue this request to wait for the new token
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers = originalRequest.headers || {};
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return apiClient(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      isRefreshing = true;

      if (typeof window !== 'undefined') {
        const refreshToken = localStorage.getItem('refresh_token');
        const isPublic = isPublicPath(window.location.pathname);

        if (!refreshToken) {
          isRefreshing = false;
          processQueue(error, null);
          localStorage.removeItem('auth_token');
          localStorage.removeItem('refresh_token');
          delete apiClient.defaults.headers.common['Authorization'];

          if (!isPublic && !isRedirectingToLogin) {
            isRedirectingToLogin = true;
            window.location.replace('/login');
            setTimeout(() => { isRedirectingToLogin = false; }, 3000);
          }
          return Promise.reject(error);
        }

        try {
          // Perform silent token renewal in background
          const res = await axios.post(`${API_URL}/api/auth/refresh`, { refreshToken });
          const { token: newAccessToken, refreshToken: newRefreshToken } = res.data?.data || {};

          if (newAccessToken) {
            localStorage.setItem('auth_token', newAccessToken);
            if (newRefreshToken) {
              localStorage.setItem('refresh_token', newRefreshToken);
            }
            apiClient.defaults.headers.common['Authorization'] = `Bearer ${newAccessToken}`;
            originalRequest.headers = originalRequest.headers || {};
            originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
            processQueue(null, newAccessToken);
            return apiClient(originalRequest);
          } else {
            throw new Error('Refresh endpoint returned empty token');
          }
        } catch (refreshErr) {
          // ONLY if refresh token ALSO failed / expired: user session is truly dead
          processQueue(refreshErr, null);
          localStorage.removeItem('auth_token');
          localStorage.removeItem('refresh_token');
          delete apiClient.defaults.headers.common['Authorization'];

          if (!isPublic && !isRedirectingToLogin) {
            isRedirectingToLogin = true;
            window.location.replace('/login');
            setTimeout(() => { isRedirectingToLogin = false; }, 3000);
          }
          return Promise.reject(refreshErr);
        } finally {
          isRefreshing = false;
        }
      }
    }

    // Auto-dispatch Toast Notification on API Errors (500, 403, 404, Network error)
    if (typeof window !== 'undefined') {
      const data = error.response?.data;
      const errorMessage =
        data?.message ||
        data?.error ||
        (Array.isArray(data?.errors)
          ? data.errors
              .map((e: unknown) => {
                if (typeof e === 'string') return e;
                if (e && typeof e === 'object') {
                  const errItem = e as { msg?: string; message?: string };
                  return errItem.msg || errItem.message || JSON.stringify(e);
                }
                return String(e);
              })
              .join(', ')
          : null) ||
        error.message ||
        'API server failed to process request. Please try again.';

      const statusCode = error.response?.status;
      const statusTitle = statusCode ? `API Error (HTTP ${statusCode})` : 'Network Connection Error';
      
      // Do not toast for cancelled requests or initial auth 401 redirects
      if (statusCode !== 401) {
        toast.error(errorMessage, statusTitle);
      }
    }

    return Promise.reject(error);
  }
);

// TypeScript interfaces for type safety
export interface User {
  id: string;
  uniqueId?: string | null;
  email: string;
  name: string | null;
  phoneNumber?: string | null;
  bio?: string | null;
  dateOfBirth?: string | null;
  avatarUrl: string | null;
  aiCredits: number;
  plan: string;
  role: string;
  allowedPlatforms?: string[];
  autopilotEnabled: boolean;
  brandContext: string | null;
  contentSummary: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SocialAccount {
  id: string;
  userId: string;
  platform: PlatformId;
  platformAccountId: string;
  username: string;
  accountName: string | null;
  accountType?: string;
  avatarUrl?: string | null;
  accessToken: string;
  refreshToken: string | null;
  expiresAt: string | null;
  isPremium?: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SocialPostLog {
  id: string;
  postId: string;
  socialAccountId: string | null;
  platform: PlatformId;
  status: 'PENDING' | 'SUCCESS' | 'FAILED';
  externalPostId: string | null;
  externalPostUrl: string | null;
  errorMessage: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  socialAccount?: {
    username: string;
    accountName: string | null;
  } | null;
}

export interface Post {
  id: string;
  userId: string;
  content: string;
  mediaUrls: string[];
  mediaType: 'IMAGE' | 'VIDEO' | null;
  targetPlatforms: PlatformId[];
  status: 'DRAFT' | 'SCHEDULED' | 'PUBLISHING' | 'PUBLISHED' | 'FAILED' | 'PARTIALLY_PUBLISHED' | 'CANCELLED';
  scheduledAt: string | null;
  publishedAt: string | null;
  aiGenerated: boolean;
  aiPrompt: string | null;
  tone?: string | null;
  formatStyle?: string | null;
  format?: string | null;
  firstComment?: string | null;
  views?: number;
  impressions?: number;
  likes?: number;
  comments?: number;
  shares?: number;
  engagementRate?: string;
  isLiveSynced?: boolean;
  createdAt: string;
  updatedAt: string;
  socialPostLogs?: SocialPostLog[];
}

export interface AIGeneratePayload {
  prompt?: string;
  topic?: string;
  platform?: string;
  tone?: string;
  adaptAllPlatforms?: boolean;
  userId?: string;
}

export interface AIGeneratedResult {
  INSTAGRAM?: string;
  LINKEDIN?: string;
  X?: string;
  FACEBOOK?: string;
  content?: string;
  adaptedPosts?: Record<string, string>;
  visualMeta?: {
    brandName?: string;
    coreSubject?: string;
    niche?: string;
    visualPrompt?: string;
    categoryPill?: string;
    heroHook?: string;
  } | null;
  modelUsed?: string;
  tokensUsed?: number;
  aiCreditsRemaining: number;
}

export interface UploadResponse {
  fileUrl: string;
  mediaType: 'IMAGE' | 'VIDEO';
  publicId: string;
  originalname: string;
  size: number;
  mimetype: string;
  isMock: boolean;
  strategyUsed: string;
}
