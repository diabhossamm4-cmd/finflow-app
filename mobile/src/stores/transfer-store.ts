import { create } from 'zustand';
import { CurrencyCode } from '../types/money.types';
import { idempotencyManager } from '../utils/idempotency';

export const TRANSFER_IDEMPOTENCY_NAMESPACE = 'transfer_wizard';

export interface TransferState {
  selectedBeneficiaryId: string | null;
  currency: CurrencyCode;
  amountInput: string;
  amountCents: bigint;
  reference: string;
  idempotencyKey: string | null;

  // Actions
  setSelectedBeneficiary: (beneficiaryId: string | null, currency?: CurrencyCode) => void;
  setAmount: (amountInput: string, amountCents: bigint) => void;
  setReference: (reference: string) => void;
  setCurrency: (currency: CurrencyCode) => void;
  acquireIdempotencyKey: () => string;
  clearIdempotencyKey: () => void;
  resetTransfer: () => void;
}

/**
 * Dedicated Zustand store for transient transfer workflow state.
 *
 * CRITICAL FINANCIAL & SECURITY INVARIANTS:
 * 1. The user's 4-digit security PIN is NEVER stored here (Zustand/memory leak prevention).
 * 2. All money amounts are stored strictly as BigInt minor units (amountCents).
 * 3. Idempotency key uses the unified namespace 'transfer_wizard' from idempotencyManager.
 */
export const useTransferStore = create<TransferState>((set, get) => ({
  selectedBeneficiaryId: null,
  currency: 'USD',
  amountInput: '',
  amountCents: 0n,
  reference: '',
  idempotencyKey: null,

  setSelectedBeneficiary: (beneficiaryId, currency) => {
    // Changing recipient clears any active idempotency key to prevent payload mismatch (409 Conflict)
    if (beneficiaryId !== get().selectedBeneficiaryId) {
      idempotencyManager.clearKey(TRANSFER_IDEMPOTENCY_NAMESPACE);
      set({
        selectedBeneficiaryId: beneficiaryId,
        idempotencyKey: null,
        ...(currency ? { currency } : {})
      });
    }
  },

  setAmount: (amountInput, amountCents) => {
    // Changing amount clears any active idempotency key to prevent payload mismatch
    if (amountCents !== get().amountCents) {
      idempotencyManager.clearKey(TRANSFER_IDEMPOTENCY_NAMESPACE);
      set({
        amountInput,
        amountCents,
        idempotencyKey: null
      });
    } else {
      set({ amountInput, amountCents });
    }
  },

  setReference: (reference) => {
    if (reference !== get().reference) {
      idempotencyManager.clearKey(TRANSFER_IDEMPOTENCY_NAMESPACE);
      set({ reference, idempotencyKey: null });
    }
  },

  setCurrency: (currency) => {
    if (currency !== get().currency) {
      idempotencyManager.clearKey(TRANSFER_IDEMPOTENCY_NAMESPACE);
      set({ currency, idempotencyKey: null });
    }
  },

  acquireIdempotencyKey: () => {
    const existing = get().idempotencyKey;
    if (existing) return existing;
    const key = idempotencyManager.getOrCreateKey(TRANSFER_IDEMPOTENCY_NAMESPACE);
    set({ idempotencyKey: key });
    return key;
  },

  clearIdempotencyKey: () => {
    idempotencyManager.clearKey(TRANSFER_IDEMPOTENCY_NAMESPACE);
    set({ idempotencyKey: null });
  },

  resetTransfer: () => {
    idempotencyManager.clearKey(TRANSFER_IDEMPOTENCY_NAMESPACE);
    set({
      selectedBeneficiaryId: null,
      currency: 'USD',
      amountInput: '',
      amountCents: 0n,
      reference: '',
      idempotencyKey: null
    });
  }
}));
