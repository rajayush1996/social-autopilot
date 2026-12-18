export interface ApiLikeError {
  message?: string;
  response?: {
    data?: {
      message?: string;
      error?: string;
    };
    status?: number;
  };
}

/**
 * Safely extract a user-facing error message from Axios/Fetch/Error values
 * without relying on `any`.
 */
export function getErrorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (typeof error === 'string' && error.trim()) {
    return error;
  }
  if (error && typeof error === 'object') {
    const apiErr = error as ApiLikeError;
    const responseMsg = apiErr.response?.data?.message || apiErr.response?.data?.error;
    if (typeof responseMsg === 'string' && responseMsg.trim()) {
      return responseMsg;
    }
    if (typeof apiErr.message === 'string' && apiErr.message.trim()) {
      return apiErr.message;
    }
  }
  return fallback;
}
