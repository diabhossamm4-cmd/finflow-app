import { apiClient } from './client';
import { normalizeApiError } from '../../utils/error-mapping';
import {
  TransactionItem,
  PaginatedTransactionsResponse,
  ListTransactionsParams
} from '../../types/transaction.types';

export const TransactionsApi = {
  /**
   * Retrieves unified paginated transaction history with optional filters.
   */
  async listTransactions(params?: ListTransactionsParams): Promise<PaginatedTransactionsResponse> {
    try {
      const response = await apiClient.get<PaginatedTransactionsResponse>('/api/transactions', {
        params
      });
      return response.data;
    } catch (error) {
      throw normalizeApiError(error);
    }
  },

  /**
   * Retrieves a single transaction by ID, enforcing user ownership.
   */
  async getTransactionById(id: string): Promise<TransactionItem> {
    try {
      const response = await apiClient.get<TransactionItem>(`/api/transactions/${id}`);
      return response.data;
    } catch (error) {
      throw normalizeApiError(error);
    }
  }
};
