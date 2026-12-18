import { io, Socket } from 'socket.io-client';
import CONFIG from '@/config';
import { STORAGE_KEYS } from '@/config/constants';
import accountEvents, { type AccountEventType } from './accountEvents';

export interface AccountStatusPayload {
  platform: string;
  action: AccountEventType;
  connected?: boolean;
  reason?: string;
  timestamp?: string;
}

export interface PostStatusPayload {
  postId: string;
  status: string;
  details?: Record<string, unknown>;
  timestamp?: string;
}

export interface AiCreditsPayload {
  aiCreditsRemaining: number;
  timestamp?: string;
}

export interface SystemNotificationPayload {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  timestamp?: string;
}

export interface PlatformConnectionStatusPayload {
  platform: string;
  connected?: boolean;
  isConnected: boolean;
  username?: string;
  timestamp?: string;
}

export const SOCKET_EVENTS = Object.freeze({
  CONNECT: 'connect',
  DISCONNECT: 'disconnect',
  JOIN_USER_ROOM: 'join_user_room',
  ACCOUNT_STATUS_CHANGED: 'account_status_changed',
  POST_STATUS_CHANGED: 'post_status_changed',
  AI_CREDITS_UPDATED: 'ai_credits_updated',
  SYSTEM_NOTIFICATION: 'system_notification',
  NOTIFICATION_NEW: 'notification:new',
  CHECK_PLATFORM: 'check_platform',
  CHECK_PLATFORM_RESPONSE: 'check_platform_response',
  CHECK_PLATFORM_CONNECTION: 'check_platform_connection',
  PLATFORM_CONNECTION_STATUS: 'platform_connection_status',
});

/**
 * Enterprise SocketClientManager Class (Frontend Singleton Manager)
 * Centralizes all WebSockets connections, strongly typed event listeners, and room joins.
 */
export class SocketClientManager {
  private socket: Socket | null = null;
  private isConnected: boolean = false;
  private currentUserId: string | null = null;

  constructor() {
    // Lazy initialization on client side
  }

  /**
   * Returns or initializes the active Socket.io instance.
   */
  public connect(): Socket | null {
    if (typeof window === 'undefined') return null;

    if (!this.socket) {
      let socketUrl = CONFIG.API_URL || (typeof window !== 'undefined' ? window.location.origin : '');
      if (socketUrl.endsWith('/api')) {
        socketUrl = socketUrl.replace(/\/api$/, '');
      }

      console.log('⚡ [SocketClientManager] Connecting to WebSocket server at:', socketUrl);

      this.socket = io(socketUrl, {
        path: '/socket.io',
        transports: ['polling', 'websocket'],
        autoConnect: true,
        reconnection: true,
        reconnectionAttempts: 20,
        reconnectionDelay: 1000,
        withCredentials: true,
      });

      this._registerBaseListeners();
    }

    return this.socket;
  }

  private _registerBaseListeners() {
    if (!this.socket) return;

    this.socket.on(SOCKET_EVENTS.CONNECT, () => {
      this.isConnected = true;
      console.log('⚡ [SocketClientManager] Connected cleanly with Socket ID:', this.socket?.id);

      const userId =
        this.currentUserId ||
        (typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEYS.USER_ID) : null);
      if (userId) {
        this.joinUserRoom(userId);
      }
    });

    this.socket.on(SOCKET_EVENTS.ACCOUNT_STATUS_CHANGED, (data: AccountStatusPayload) => {
      console.log('⚡ [SocketClientManager] Event received: account_status_changed', data);
      accountEvents.notifyAccountChange(data.action, data.platform);
    });

    this.socket.on(SOCKET_EVENTS.DISCONNECT, (reason) => {
      this.isConnected = false;
      console.log('⚡ [SocketClientManager] Disconnected:', reason);
    });

    this.socket.on('connect_error', (err) => {
      console.warn('⚡ [SocketClientManager] Connection notice:', err.message);
    });
  }

  /**
   * Join private user room for targeted socket updates.
   */
  public joinUserRoom(userId: string) {
    if (!userId) return;
    this.currentUserId = userId;
    const socket = this.connect();
    if (socket?.connected) {
      socket.emit(SOCKET_EVENTS.JOIN_USER_ROOM, userId);
    }
  }

  /**
   * Subscribe to Account Status Changed events.
   * Returns cleanup unsubscribe function.
   */
  public onAccountStatusChange(callback: (data: AccountStatusPayload) => void): () => void {
    const socket = this.connect();
    if (!socket) return () => {};

    socket.on(SOCKET_EVENTS.ACCOUNT_STATUS_CHANGED, callback);
    return () => {
      socket.off(SOCKET_EVENTS.ACCOUNT_STATUS_CHANGED, callback);
    };
  }

  /**
   * Subscribe to Post Status Changed events.
   * Returns cleanup unsubscribe function.
   */
  public onPostStatusChange(callback: (data: PostStatusPayload) => void): () => void {
    const socket = this.connect();
    if (!socket) return () => {};

    socket.on(SOCKET_EVENTS.POST_STATUS_CHANGED, callback);
    return () => {
      socket.off(SOCKET_EVENTS.POST_STATUS_CHANGED, callback);
    };
  }

  /**
   * Subscribe to AI Credits updates.
   * Returns cleanup unsubscribe function.
   */
  public onAiCreditsUpdate(callback: (data: AiCreditsPayload) => void): () => void {
    const socket = this.connect();
    if (!socket) return () => {};

    socket.on(SOCKET_EVENTS.AI_CREDITS_UPDATED, callback);
    return () => {
      socket.off(SOCKET_EVENTS.AI_CREDITS_UPDATED, callback);
    };
  }

  /**
   * Subscribe to "notification:new" Push Notifications.
   * Returns cleanup unsubscribe function.
   */
  public onNewNotification(callback: (data: SystemNotificationPayload) => void): () => void {
    const socket = this.connect();
    if (!socket) return () => {};

    socket.on(SOCKET_EVENTS.NOTIFICATION_NEW, callback);
    socket.on(SOCKET_EVENTS.SYSTEM_NOTIFICATION, callback);
    return () => {
      socket.off(SOCKET_EVENTS.NOTIFICATION_NEW, callback);
      socket.off(SOCKET_EVENTS.SYSTEM_NOTIFICATION, callback);
    };
  }

  public onNotification(callback: (data: SystemNotificationPayload) => void): () => void {
    return this.onNewNotification(callback);
  }

  /**
   * Send realtime WebSocket request to check if a specific platform is connected for the current user.
   */
  public checkPlatform(platform: string, userId?: string) {
    const socket = this.connect();
    const resolvedUserId =
      userId ||
      this.currentUserId ||
      (typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEYS.USER_ID) || undefined : undefined);
    if (socket) {
      socket.emit(SOCKET_EVENTS.CHECK_PLATFORM, { platform, userId: resolvedUserId });
    }
  }

  public checkPlatformConnection(platform: string, userId?: string) {
    this.checkPlatform(platform, userId);
  }

  /**
   * Subscribe to "check_platform" response from backend ({ platform: "LINKEDIN", connected: true|false }).
   */
  public onPlatformCheck(callback: (data: { platform: string; connected: boolean; isConnected: boolean; username?: string }) => void): () => void {
    const socket = this.connect();
    if (!socket) return () => {};

    const platformConnectionHandler = (data: PlatformConnectionStatusPayload) => {
      callback({
        platform: data.platform,
        connected: Boolean(data.connected ?? data.isConnected),
        isConnected: Boolean(data.isConnected ?? data.connected),
        username: data.username,
      });
    };

    socket.on(SOCKET_EVENTS.CHECK_PLATFORM, callback);
    socket.on(SOCKET_EVENTS.CHECK_PLATFORM_RESPONSE, callback);
    socket.on(SOCKET_EVENTS.PLATFORM_CONNECTION_STATUS, platformConnectionHandler);

    return () => {
      socket.off(SOCKET_EVENTS.CHECK_PLATFORM, callback);
      socket.off(SOCKET_EVENTS.CHECK_PLATFORM_RESPONSE, callback);
      socket.off(SOCKET_EVENTS.PLATFORM_CONNECTION_STATUS, platformConnectionHandler);
    };
  }

  public onPlatformConnectionStatus(callback: (data: PlatformConnectionStatusPayload) => void): () => void {
    return this.onPlatformCheck((data) => callback(data));
  }

  /**
   * Listen to generic custom socket event from backend.
   */
  public on(eventName: string, callback: (...args: unknown[]) => void) {
    const socket = this.connect();
    if (socket) {
      socket.on(eventName, callback);
    }
  }

  /**
   * Unsubscribe from generic custom socket event.
   */
  public off(eventName: string, callback?: (...args: unknown[]) => void) {
    if (this.socket) {
      if (callback) {
        this.socket.off(eventName, callback);
      } else {
        this.socket.off(eventName);
      }
    }
  }

  /**
   * Emit custom socket event to backend.
   */
  public emit(eventName: string, data?: unknown) {
    const socket = this.connect();
    if (socket) {
      socket.emit(eventName, data);
    }
  }

  /**
   * Disconnect socket instance.
   */
  public disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.isConnected = false;
    }
  }

  public getSocket(): Socket | null {
    return this.socket || this.connect();
  }
}

// Singleton Instance
export const socketClient = new SocketClientManager();

// Backwards-Compatible Function Export
export function getSocket(): Socket | null {
  return socketClient.connect();
}

export default socketClient;
