export const CURRENCIES = ['USD', 'EUR', 'EGP', 'GBP'];

export const ACCOUNT_TYPES = {
  ASSET: 'ASSET',         // Cash at bank, liquid holdings
  LIABILITY: 'LIABILITY', // Customer deposits (obligations)
  EQUITY: 'EQUITY',       // Retained earnings, capital
  REVENUE: 'REVENUE',     // Fees earned
  EXPENSE: 'EXPENSE',     // Third-party costs
  CLEARING: 'CLEARING'    // Transit / FX intermediate clearing
};

export const POSTING_DIRECTIONS = {
  DEBIT: 'DEBIT',
  CREDIT: 'CREDIT'
};

export const TRANSACTION_TYPES = {
  DEPOSIT: 'DEPOSIT',
  WITHDRAWAL: 'WITHDRAWAL',
  EXCHANGE: 'EXCHANGE',
  TRANSFER: 'TRANSFER',
  FEE: 'FEE'
};

// System Clearing Accounts Codes
export const SYSTEM_ACCOUNTS = {
  BANK_SETTLEMENT: (currency: string) => `ASSET:BANK:${currency}`,
  CUSTOMER_WALLET: (userId: string, currency: string) => `LIABILITY:USER:${userId}:${currency}`,
  FX_CLEARING: (currency: string) => `CLEARING:FX:${currency}`,
  FEE_REVENUE: (currency: string) => `REVENUE:FEE:${currency}`,
  TRANSFER_CLEARING: (currency: string) => `CLEARING:TRANSFER:${currency}`
};
