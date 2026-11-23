/**
 * Standardized API response and error contracts for FinFlow Mobile
 */
export interface AppError {
  statusCode: number;
  code: string;
  message: string;
  details?: Record<string, unknown>;
  isNetworkError?: boolean;
}

export interface ApiResponse<T> {
  data: T;
  statusCode: number;
}
