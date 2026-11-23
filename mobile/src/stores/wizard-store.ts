import { create } from 'zustand';
import { CurrencyCode } from '../types/money.types';
import { useTransferStore } from './transfer-store';

export { useTransferStore };

export interface WizardState {
  beneficiaryId: string | null;
  currency: CurrencyCode;
  amountInput: string;
  amountCents: bigint;
  reference: string;
  idempotencyKey: string | null;

  setBeneficiary: (beneficiaryId: string, currency: CurrencyCode) => void;
  setAmount: (amountInput: string, amountCents: bigint) => void;
  setReference: (reference: string) => void;
  acquireIdempotencyKey: () => string;
  resetWizard: () => void;
}

/**
 * Backward-compatibility bridge for auth-store and tests.
 * For all new money transfer functionality, use `useTransferStore`.
 */
export const useWizardStore = create<WizardState>((set, get) => ({
  beneficiaryId: null,
  currency: 'USD',
  amountInput: '',
  amountCents: 0n,
  reference: '',
  idempotencyKey: null,

  setBeneficiary: (beneficiaryId, currency) => {
    useTransferStore.getState().setSelectedBeneficiary(beneficiaryId, currency);
    set({ beneficiaryId, currency });
  },

  setAmount: (amountInput, amountCents) => {
    useTransferStore.getState().setAmount(amountInput, amountCents);
    set({ amountInput, amountCents });
  },

  setReference: (reference) => {
    useTransferStore.getState().setReference(reference);
    set({ reference });
  },

  acquireIdempotencyKey: () => {
    const key = useTransferStore.getState().acquireIdempotencyKey();
    set({ idempotencyKey: key });
    return key;
  },

  resetWizard: () => {
    useTransferStore.getState().resetTransfer();
    set({
      beneficiaryId: null,
      currency: 'USD',
      amountInput: '',
      amountCents: 0n,
      reference: '',
      idempotencyKey: null
    });
  }
}));
