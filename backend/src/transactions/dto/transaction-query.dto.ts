export interface TransactionQueryFilters {
  type?: string;
  direction?: string;
  currency?: string;
  status?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}
