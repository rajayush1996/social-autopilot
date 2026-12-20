import type { AxiosRequestConfig } from 'axios';
import { apiClient, User, SocialAccount, Post, AIGeneratedResult, UploadResponse } from '@/lib/api';
import { API_ENDPOINTS } from '@/config/constants';
import type { PlatformId } from '@/config/platforms';
import { IMAGE_ASPECT_RATIOS, type ImageAspectRatio } from '@/constants/platforms';
import type { JourneyPlanOption, ScanDocumentsResponse } from '@/utils/omniBrainHelpers';
import type { ScheduleStyleConfig, ScheduleImageConfig } from '@/utils/scheduleHelpers';

export interface FeatureConfig {
  id: string;
  feature: string;
  isPremium: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AutomationSchedule {
  id: string;
  userId: string;
  name: string;
  daysOfWeek: string[];
  draftTimeOfDay?: string;
  timeOfDay: string;
  timezone: string;
  repeatType: string;
  isActive: boolean;
  targetPlatforms: PlatformId[];
  targetAccountIds?: string[];
  tone: string;
  topicPrompt?: string;
  includeImage?: boolean;
  imageMode?: string;
  customImageUrl?: string | null;
  journeyPlan?: JourneyPlanOption | null;
  voiceSamples?: string[];
  styleConfig?: ScheduleStyleConfig;
  imageConfig?: ScheduleImageConfig;
  lastDraftAt?: string;
  lastRunAt?: string;
  nextRunAt?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * ApiService
 * Encapsulates all backend HTTP interactions. Zero hardcoded paths or parameters in components.
 */
export class ApiService {
  /**
   * Generic HTTP passthrough helpers
   */
  static async get<T = unknown>(url: string, config?: AxiosRequestConfig) {
    return apiClient.get<T>(url, config);
  }

  static async post<T = unknown>(url: string, data?: unknown, config?: AxiosRequestConfig) {
    return apiClient.post<T>(url, data, config);
  }

  static async put<T = unknown>(url: string, data?: unknown, config?: AxiosRequestConfig) {
    return apiClient.put<T>(url, data, config);
  }

  static async delete<T = unknown>(url: string, config?: AxiosRequestConfig) {
    return apiClient.delete<T>(url, config);
  }

  /**
   * Fetch system dispatcher status (Admin setting check)
   */
  static async getDispatcherStatus(): Promise<{ dispatcherEnabled: boolean }> {
    const response = await apiClient.get(API_ENDPOINTS.DISPATCHER_STATUS);
    return response.data?.data || { dispatcherEnabled: false };
  }

  /**
   * Fetch all user automation schedules
   */
  static async getUserSchedules(): Promise<{ dispatcherEnabled: boolean; schedules: AutomationSchedule[] }> {
    const response = await apiClient.get(API_ENDPOINTS.SCHEDULES);
    return {
      dispatcherEnabled: response.data?.data?.dispatcherEnabled ?? true,
      schedules: response.data?.data?.schedules || [],
    };
  }

  /**
   * Create a new alarm-style automation schedule
   */
  static async createSchedule(payload: Partial<AutomationSchedule>): Promise<AutomationSchedule> {
    const response = await apiClient.post(API_ENDPOINTS.SCHEDULES, payload);
    return response.data?.data?.schedule;
  }

  /**
   * Update an existing schedule
   */
  static async updateSchedule(id: string, payload: Partial<AutomationSchedule>): Promise<AutomationSchedule> {
    const response = await apiClient.put(`${API_ENDPOINTS.SCHEDULES}/${id}`, payload);
    return response.data?.data?.schedule;
  }

  /**
   * Quick toggle schedule active state (Alarm switch)
   */
  static async toggleSchedule(id: string, isActive?: boolean): Promise<AutomationSchedule> {
    const response = await apiClient.patch(API_ENDPOINTS.TOGGLE_SCHEDULE(id), { isActive });
    return response.data?.data?.schedule;
  }

  /**
   * Delete schedule
   */
  static async deleteSchedule(id: string): Promise<void> {
    await apiClient.delete(`${API_ENDPOINTS.SCHEDULES}/${id}`);
  }

  /**
   * Scan multi-format documents via OmniBrain and return 3 phase-by-phase journey blueprints.
   */
  static async scanScheduleDocuments(files: File[], prompt: string = ''): Promise<ScanDocumentsResponse> {
    const formData = new FormData();
    files.forEach((file) => {
      formData.append('files', file);
    });
    formData.append('prompt', prompt);

    const response = await apiClient.post(API_ENDPOINTS.SCAN_SCHEDULE_DOCUMENTS, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      timeout: 35000,
    });
    return response.data?.data;
  }

  /**
   * Trigger immediate execution of a specific schedule
   */
  static async runScheduleNow(id: string, updateExistingPostId?: string): Promise<Record<string, unknown>> {
    const response = await apiClient.post(API_ENDPOINTS.RUN_SCHEDULE_NOW(id), { updateExistingPostId });
    return response.data?.data;
  }

  /**
   * Admin: Toggle global Scheduling Dispatcher status
   */
  static async setAdminDispatcherStatus(enabled: boolean): Promise<boolean> {
    const response = await apiClient.post(API_ENDPOINTS.ADMIN_TOGGLE_DISPATCHER, { enabled });
    return response.data?.data?.dispatcherEnabled ?? enabled;
  }

  /**
   * Admin: Trigger full dispatcher execution cycle
   */
  static async triggerDispatcherCycle(): Promise<Record<string, unknown>> {
    const response = await apiClient.post(API_ENDPOINTS.ADMIN_TRIGGER_DISPATCHER);
    return response.data?.data;
  }


  /**
   * Fetch user profile details (credits, plan, autopilot settings)
   */
  static async getUserProfile(userId: string = 'me'): Promise<User> {
    const response = await apiClient.get(API_ENDPOINTS.USER_PROFILE(userId));
    return response.data?.data?.user;
  }

  /**
   * Update user plan (mock subscription plan billing changes)
   */
  static async updateUserPlan(userId: string, plan: 'FREE' | 'PREMIUM'): Promise<User> {
    const response = await apiClient.patch(API_ENDPOINTS.UPDATE_PLAN(userId), { plan });
    return response.data?.data?.user;
  }

  /**
   * Update user role (mock RBAC testing helper)
   */
  static async updateUserRole(userId: string, role: 'USER' | 'ADMIN'): Promise<User> {
    const response = await apiClient.patch(API_ENDPOINTS.UPDATE_ROLE(userId), { role });
    return response.data?.data?.user;
  }

  /**
   * Fetch connected social media accounts for a user
   */
  static async getConnectedAccounts(userId?: string): Promise<SocialAccount[]> {
    const url = userId ? `${API_ENDPOINTS.GET_ACCOUNTS}?userId=${userId}` : API_ENDPOINTS.GET_ACCOUNTS;
    const response = await apiClient.get(url);
    return response.data?.data?.accounts || [];
  }

  /**
   * Generate platform OAuth authorization redirect URL
   */
  static async getOAuthUrl(platform: PlatformId, accountType: 'PERSONAL' | 'ORGANIZATION' = 'PERSONAL'): Promise<string> {
    const response = await apiClient.get(`${API_ENDPOINTS.OAUTH_REDIRECT_URL}?platform=${platform}&accountType=${accountType}`);
    return response.data?.data?.authUrl;
  }

  /**
   * Disconnect a linked social account
   */
  static async disconnectAccount(accountId: string): Promise<SocialAccount> {
    const response = await apiClient.delete(API_ENDPOINTS.DISCONNECT_ACCOUNT(accountId));
    return response.data?.data?.account;
  }

  /**
   * Connect a mock profile directly (Simulation mode helper)
   */
  static async connectMockAccount(platform: string, username: string, accountType: string = 'PERSONAL', avatarUrl?: string): Promise<SocialAccount> {
    const response = await apiClient.post(API_ENDPOINTS.CONNECT_ACCOUNT, {
      platform,
      username,
      accountType,
      avatarUrl,
    });
    return response.data?.data?.account;
  }

  /**
   * Upload image or video with real-time upload progress tracking and target platform compression
   */
  static async uploadMedia(
    file: File,
    onProgress?: (percent: number) => void,
    targetPlatform: string = 'instagram_feed'
  ): Promise<UploadResponse> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('targetPlatform', targetPlatform);
    const response = await apiClient.post(API_ENDPOINTS.UPLOAD_MEDIA, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (progressEvent) => {
        if (progressEvent.total) {
          const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          if (onProgress) onProgress(percent);
        }
      },
    });
    return response.data?.data;
  }

  /**
   * Generate post content optimized for social platforms using AI
   */
  static async generateAiContent(
    prompt: string, 
    tone: string, 
    platforms?: string[],
    options?: {
      emojiDensity?: string;
      hashtagCount?: string;
      formatStyle?: string;
      contentLength?: string;
      articleUrl?: string;
    }
  ): Promise<AIGeneratedResult> {
    const payload = {
      prompt,
      tone,
      platforms: platforms || ['INSTAGRAM', 'LINKEDIN', 'X'],
      targetPlatforms: platforms || ['INSTAGRAM', 'LINKEDIN', 'X'],
      adaptAllPlatforms: true,
      emojiDensity: options?.emojiDensity || 'MEDIUM',
      hashtagCount: options?.hashtagCount || 'MODERATE',
      formatStyle: options?.formatStyle || 'SINGLE',
      contentLength: options?.contentLength || 'BALANCED',
      articleUrl: options?.articleUrl || '',
    };
    const response = await apiClient.post(API_ENDPOINTS.AI_GENERATE, payload);
    return response.data?.data;
  }

  /**
   * Magic AI Prompt Enhancer: Expands a raw 2-3 word thought into an optimized prompt
   */
  static async enhancePrompt(
    rawThought: string,
    platform: string = 'GENERAL',
    tone: string = 'ENGAGING'
  ): Promise<{
    enhancedPrompt: string;
    originalThought: string;
    angles?: Array<{ id: string; badge: string; title: string; prompt: string }>;
  }> {
    const response = await apiClient.post('/api/posts/enhance-prompt', {
      rawThought,
      platform,
      tone,
    });
    return response.data?.data || { enhancedPrompt: rawThought, originalThought: rawThought };
  }

  /**
   * Fetch list of posts in the system
   */
  static async getPosts(userId?: string): Promise<Post[]> {
    const url = userId ? `${API_ENDPOINTS.POSTS}?limit=100&userId=${userId}` : `${API_ENDPOINTS.POSTS}?limit=100`;
    const response = await apiClient.get(url);
    return response.data?.data?.posts || [];
  }

  /**
   * Fetch a single post by ID
   */
  static async getPostById(postId: string): Promise<Post | null> {
    const response = await apiClient.get(`${API_ENDPOINTS.POSTS}/${postId}`);
    return response.data?.data?.post || null;
  }

  /**
   * Create or schedule a new post
   */
  static async createPost(payload: {
    userId?: string;
    content: string;
    mediaUrls?: string[];
    mediaType?: 'IMAGE' | 'VIDEO' | null;
    targetPlatforms: PlatformId[];
    targetAccountIds?: string[];
    scheduledAt?: string | null;
    publishNow: boolean;
    firstComment?: string;
    autoLike?: boolean;
    aiPrompt?: string;
    aiGenerated?: boolean;
    tone?: string;
  }): Promise<Post> {
    const response = await apiClient.post(API_ENDPOINTS.POSTS, payload);
    return response.data?.data?.post;
  }

  /**
   * Cancel scheduled publication post
   */
  static async cancelPost(postId: string): Promise<Post> {
    const response = await apiClient.patch(API_ENDPOINTS.CANCEL_POST(postId));
    return response.data?.data?.post;
  }

  /**
   * Retry / Republish a failed post
   */
  static async retryPost(postId: string): Promise<Record<string, unknown>> {
    const response = await apiClient.post(`/api/posts/${postId}/retry`);
    return response.data?.data;
  }

  /**
   * Update an existing post (content, media, or status)
   */
  static async updatePost(postId: string, data: Partial<Post> & Record<string, unknown>): Promise<Post> {
    const response = await apiClient.patch(`/api/posts/${postId}`, data);
    return response.data?.data?.post || response.data?.data;
  }

  /**
   * Publish a post immediately
   */
  static async publishPost(postId: string): Promise<Record<string, unknown>> {
    const response = await apiClient.post(`/api/posts/${postId}/retry`);
    return response.data?.data;
  }

  /**
   * Delete a post from database and queue
   */
  static async deletePost(postId: string): Promise<Record<string, unknown>> {
    const response = await apiClient.delete(`/api/posts/${postId}`);
    return response.data?.data;
  }

  /**
   * Manually trigger overdue posts synchronization
   */
  static async triggerSchedulerSync(): Promise<Record<string, unknown>> {
    const response = await apiClient.post(API_ENDPOINTS.TRIGGER_SCHEDULER);
    return response.data?.data;
  }

  // --- Admin & Autopilot API integration ---

  /**
   * Update autopilot toggle and context settings for a user
   */
  static async updateAutopilotSettings(payload: {
    userId: string;
    autopilotEnabled?: boolean;
    brandContext?: string;
  }): Promise<Record<string, unknown>> {
    const response = await apiClient.post(API_ENDPOINTS.UPDATE_SETTINGS, payload);
    return response.data?.data;
  }

  /**
   * Fetch all features configured in admin settings
   */
  static async getFeatures(): Promise<FeatureConfig[]> {
    const response = await apiClient.get(API_ENDPOINTS.GET_FEATURES);
    return response.data?.data?.features || [];
  }

  /**
   * Toggle isPremium flag for a specific feature (Admin control)
   */
  static async updateFeaturePremium(featureName: string, isPremium: boolean): Promise<FeatureConfig> {
    const response = await apiClient.patch(API_ENDPOINTS.UPDATE_FEATURE(featureName), { isPremium });
    return response.data?.data?.feature;
  }

  /**
   * Manually execute the daily Autopilot generation cycle immediately (Admin control)
   */
  static async triggerAutopilotCycle(): Promise<unknown[]> {
    const response = await apiClient.post(API_ENDPOINTS.TRIGGER_AUTOPILOT);
    return response.data?.data?.reports || [];
  }

  // --- User Authentication integration ---

  /**
   * Register a new user profile
   */
  static async register(payload: { name: string; email: string; password: string }): Promise<Record<string, unknown>> {
    const response = await apiClient.post(API_ENDPOINTS.REGISTER, payload);
    return response.data?.data;
  }

  /**
   * Resend a fresh 2-minute verification email
   */
  static async resendVerification(payload: { email: string }): Promise<Record<string, unknown>> {
    const response = await apiClient.post('/api/auth/resend-verification', payload);
    return response.data;
  }

  /**
   * Authenticate credentials and return JWT token
   */
  static async login(payload: { email: string; password: string }): Promise<{
    token?: string;
    refreshToken?: string;
    tokens?: { token?: string; accessToken?: string; refreshToken?: string };
    user: User;
  }> {
    const response = await apiClient.post(API_ENDPOINTS.LOGIN, payload);
    return response.data?.data;
  }

  /**
   * Fetch persistent user notifications & unread count
   */
  static async getNotifications(): Promise<{
    notifications: Array<{
      id: string;
      title: string;
      message: string;
      type: 'info' | 'success' | 'warning' | 'error';
      read: boolean;
      createdAt: string;
    }>;
    unreadCount: number;
  }> {
    try {
      const response = await apiClient.get('/api/notifications');
      return response.data?.data || { notifications: [], unreadCount: 0 };
    } catch {
      return { notifications: [], unreadCount: 0 };
    }
  }

  /**
   * Mark a notification as read
   */
  static async markNotificationRead(id: string): Promise<boolean> {
    try {
      await apiClient.patch(`/api/notifications/${id}/read`);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Mark all notifications as read
   */
  static async markAllNotificationsRead(): Promise<boolean> {
    try {
      await apiClient.patch('/api/notifications/read-all');
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Fetch currently authenticated user session details
   */
  static async getMe(): Promise<User> {
    const response = await apiClient.get(API_ENDPOINTS.ME);
    return response.data?.data?.user;
  }

  /**
   * Update Profile Details (Avatar, Phone, Bio, Date of Birth)
   */
  static async updateUserProfile(payload: {
    name?: string;
    phoneNumber?: string;
    bio?: string;
    dateOfBirth?: string;
    avatarUrl?: string;
  }): Promise<User> {
    const response = await apiClient.patch('/api/auth/me', payload);
    return response.data?.data?.user;
  }

  /**
   * Super Admin: Grant / set AI credits by User ID or Unique Tag ID
   */
  static async grantUserCredits(payload: {
    uniqueId?: string;
    targetUserId?: string;
    freeCreditValue: number;
  }): Promise<{ user?: { name?: string; email?: string }; message?: string } & Record<string, unknown>> {
    const response = await apiClient.post('/api/admin/set-credits', payload);
    return response.data?.data;
  }

  /**
   * Fetch plan feature matrix (Allowed platforms per plan)
   */
  static async getPlanFeatures(): Promise<Record<string, { allowedPlatforms: string[]; maxAiCredits?: number }>> {
    try {
      const response = await apiClient.get('/api/admin/plan-features');
      return response.data?.data?.matrix;
    } catch {
      return {
        FREE: { allowedPlatforms: ['INSTAGRAM', 'LINKEDIN'], maxAiCredits: 15 },
        PRO: { allowedPlatforms: ['INSTAGRAM', 'LINKEDIN', 'X'], maxAiCredits: 500 },
        ENTERPRISE: { allowedPlatforms: ['INSTAGRAM', 'LINKEDIN', 'X'], maxAiCredits: 9999 },
      };
    }
  }

  /**
   * Super Admin: Update plan feature matrix
   */
  static async setPlanFeatures(matrix: Record<string, { allowedPlatforms: string[]; maxAiCredits?: number }>): Promise<Record<string, unknown>> {
    const response = await apiClient.post('/api/admin/plan-features', { matrix });
    return response.data?.data;
  }

  /**
   * 🔬 Diagnoses post virality score, hook critique, and improved viral hook.
   */
  static async diagnosePost(payload: { content: string; platform?: string; metrics?: Record<string, unknown> }): Promise<{
    success: boolean;
    viralityScore: number;
    breakdown: {
      hookScore: number;
      hookCritique: string;
      readabilityScore: number;
      readabilityCritique: string;
      ctaScore: number;
      ctaCritique: string;
    };
    viralFixes: string[];
    improvedViralHook: string;
    platform: string;
  }> {
    const response = await apiClient.post('/api/analytics/diagnose-post', payload);
    return response.data;
  }

  /**
   * 🕒 Fetch Follower Prime-Time Radar & Golden Windows.
   */
  static async getAudiencePeakTimes(): Promise<{
    success: boolean;
    lastUpdated: string;
    slots: Record<string, Array<{ time: string; timeFormatted: string; confidence: string; label: string }>>;
    activePrimeWindow: {
      platform: string;
      time: string;
      timeFormatted: string;
      reachMultiplier: string;
      message: string;
    };
  }> {
    const response = await apiClient.get('/api/analytics/audience-peak-times');
    return response.data;
  }

  /**
   * 🏷️ Fetch High-Yield Trending Hashtags with reach multipliers.
   */
  static async getTrendingHashtags(): Promise<{
    success: boolean;
    hashtags: Array<{ tag: string; reachMultiplier: string; engagementRate: string; category: string }>;
  }> {
    const response = await apiClient.get('/api/analytics/trending-hashtags');
    return response.data;
  }

  /**
   * 📊 Fetch Aggregated Dashboard Summary (real DB stats, queue, accounts).
   */
  static async getDashboardSummary(): Promise<{
    success: boolean;
    stats: {
      totalPublished: number;
      totalScheduled: number;
      totalFailed: number;
      activeChannelsCount: number;
      aiCreditsRemaining: number;
      estimatedHoursSaved: number;
    };
    accounts: SocialAccount[];
    upcomingQueue: Post[];
    recentActivity: Post[];
  }> {
    const response = await apiClient.get('/api/analytics/dashboard-summary');
    return response.data;
  }

  /**
   * 📈 Fetch Real PostgreSQL Analytics & Intelligence Report
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  static async getAnalyticsReport(params?: { range?: string; platform?: string }): Promise<any> {
    const query = new URLSearchParams();
    if (params?.range) query.set('range', params.range);
    if (params?.platform) query.set('platform', params.platform);
    const qs = query.toString() ? `?${query.toString()}` : '';
    const response = await apiClient.get(`/api/analytics/report${qs}`);
    return response.data;
  }

  /**
   * 🎨 Generate Multi-Day Themed Batch Assets for Visual Campaigns.
   */
  static async generateBatchAssets(payload: {
    totalDays?: number;
    themeStyle?: string;
    topicPrompt?: string;
  }): Promise<{
    success: boolean;
    totalDays: number;
    themeStyle: string;
    assets: Array<{ day: number; id: string; name: string; url: string; prompt: string; themeStyle: string }>;
  }> {
    const response = await apiClient.post('/api/campaigns/generate-batch-assets', payload);
    return response.data;
  }

  /**
   * ⚡ Omni-Prompt Batch Drafts Generator for Dashboard
   */
  static async omniGenerate(payload: {
    prompt: string;
    platform?: string;
    count?: number;
  }): Promise<{
    success: boolean;
    prompt: string;
    drafts: string[];
  }> {
    const response = await apiClient.post('/api/dashboard/omni-generate', payload);
    return response.data;
  }

  /**
   * Alias for quick AI post generation
   */
  static async generateAiPost(payload: {
    prompt: string;
    platform?: string;
    tone?: string;
  }): Promise<{ content: string }> {
    const result = await this.generateAiContent(payload.prompt, payload.tone || 'ENGAGING', [payload.platform || 'LINKEDIN']);
    const r = result as AIGeneratedResult & { content?: string };
    return {
      content: r?.adaptedPosts?.[payload.platform || 'LINKEDIN'] || r?.content || '',
    };
  }

  /**
   * 🔄 Live Sync Post Engagement Metrics (Likes, Comments, Shares, Reach) from platform API
   */
  static async syncPostMetrics(postId: string): Promise<{
    views: number;
    likes: number;
    comments: number;
    shares: number;
    engagementRate: string;
    isLiveSynced: boolean;
  }> {
    const response = await apiClient.post(`/api/posts/${postId}/sync-metrics`);
    return response.data?.data?.metrics;
  }

  /**
   * 🎨 1-Click Generate or Regenerate AI Visual Graphic for a post
   */
  static async generatePostImage(postId: string): Promise<{ post: Post; imageUrl: string }> {
    const response = await apiClient.post(`/api/posts/${postId}/generate-image`);
    return response.data?.data;
  }

  /**
   * 🖼️ Update post media attachments directly
   */
  static async updatePostMedia(postId: string, mediaUrls: string[], mediaType: string = 'IMAGE'): Promise<Post> {
    const response = await apiClient.patch(`/api/posts/${postId}`, {
      mediaUrls,
      mediaType,
    });
    return response.data?.data;
  }

  /**
   * ⚡ Generate a live sample Flux visual graphic from a prompt
   */
  static async generateSampleVisual(
    topic: string,
    brandName?: string,
    content?: string,
    tone?: string,
    renderTypography: boolean = true,
    aspectRatio: ImageAspectRatio = IMAGE_ASPECT_RATIOS.SQUARE,
    options?: { engine?: 'AUTO' | 'FLUX' | 'BRANDED_CARD'; visualStyle?: string }
  ): Promise<{ imageUrl: string; provider: string }> {
    const response = await apiClient.post('/api/posts/sample-visual', {
      topic,
      brandName,
      content,
      tone,
      renderTypography,
      aspectRatio,
      ...(options?.engine ? { engine: options.engine } : {}),
      ...(options?.visualStyle ? { visualStyle: options.visualStyle } : {}),
    });
    return response.data?.data;
  }

  /**
   * 🌐 Fetch public platform status matrix (Landing page & Client)
   */
  static async getPlatformStatusMatrix(): Promise<Record<string, 'ENABLED' | 'COMING_SOON' | 'DISABLED'>> {
    try {
      const response = await apiClient.get(API_ENDPOINTS.PLATFORM_STATUS);
      return response.data?.data?.statusMatrix || {
        INSTAGRAM: 'ENABLED',
        LINKEDIN: 'ENABLED',
        LINKEDIN_COMMUNITY: 'COMING_SOON',
        FACEBOOK: 'COMING_SOON',
        X: 'COMING_SOON',
        YOUTUBE: 'COMING_SOON',
        THREADS: 'COMING_SOON',
        PINTEREST: 'COMING_SOON',
        REDDIT: 'COMING_SOON',
        BLUESKY: 'COMING_SOON',
        MASTODON: 'COMING_SOON',
      };
    } catch {
      return {
        INSTAGRAM: 'ENABLED',
        LINKEDIN: 'ENABLED',
        LINKEDIN_COMMUNITY: 'COMING_SOON',
        FACEBOOK: 'COMING_SOON',
        X: 'COMING_SOON',
        YOUTUBE: 'COMING_SOON',
        THREADS: 'COMING_SOON',
        PINTEREST: 'COMING_SOON',
        REDDIT: 'COMING_SOON',
        BLUESKY: 'COMING_SOON',
        MASTODON: 'COMING_SOON',
      };
    }
  }

  /**
   * 👑 Super Admin: Fetch admin platform status matrix
   */
  static async getAdminPlatformStatusMatrix(): Promise<Record<string, 'ENABLED' | 'COMING_SOON' | 'DISABLED'>> {
    const response = await apiClient.get(API_ENDPOINTS.ADMIN_PLATFORM_STATUS);
    return response.data?.data?.statusMatrix || {};
  }

  /**
   * Fetch persisted Engagement Studio rules
   */
  static async getEngagementSettings(): Promise<Record<string, unknown> | null> {
    try {
      const response = await apiClient.get('/api/auth/engagement-settings');
      return response.data?.data?.settings || null;
    } catch {
      return null;
    }
  }

  /**
   * Persist Engagement Studio rules to backend database
   */
  static async saveEngagementSettings(settings: object): Promise<Record<string, unknown>> {
    const response = await apiClient.put('/api/auth/engagement-settings', { settings });
    return response.data?.data?.settings || settings;
  }

  /**
   * 👑 Super Admin: Update platform status matrix
   */
  static async updateAdminPlatformStatusMatrix(statusMatrix: Record<string, string>): Promise<Record<string, string>> {
    const response = await apiClient.put(API_ENDPOINTS.ADMIN_PLATFORM_STATUS, { statusMatrix });
    return response.data?.data?.statusMatrix;
  }
}

export default ApiService;


