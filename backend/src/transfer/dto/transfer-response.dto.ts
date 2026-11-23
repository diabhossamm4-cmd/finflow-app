/**
 * Response DTO for Transfer operations.
 * Preserves Phase 1 contract compatibility while guaranteeing type safety and clean serialization.
 */
export class TransferResponseDto {
  id!: string;
  transfer_id!: string;
  userId!: string;
  user_id!: string;
  beneficiaryId!: string;
  beneficiary_id!: string;
  beneficiaryName!: string;
  beneficiary_name!: string;
  sourceCurrency!: string;
  source_currency!: string;
  targetCurrency!: string;
  target_currency!: string;
  currency!: string;
  amountCents!: string;
  amount_cents!: number;
  feeCents!: string;
  fee_cents!: number;
  targetAmountCents!: string;
  target_amount_cents!: number;
  exchangeRate!: string;
  exchange_rate!: number;
  status!: string;
  reference!: string | null;
  idempotencyKey!: string | null;
  idempotency_key!: string | null;
  createdAt!: string;
  created_at!: string;
  updatedAt!: string;
  updated_at!: string;

  static fromEntity(entity: any, beneficiaryName: string = 'Beneficiary'): TransferResponseDto {
    const createdAt = entity.created_at instanceof Date ? entity.created_at.toISOString() : String(entity.created_at);
    const updatedAt = entity.updated_at instanceof Date ? entity.updated_at.toISOString() : (entity.updated_at ? String(entity.updated_at) : createdAt);
    const amountStr = String(entity.source_amount_cents);
    const feeStr = String(entity.fee_cents);
    const targetStr = String(entity.target_amount_cents);
    const rateStr = entity.exchange_rate !== undefined ? String(entity.exchange_rate) : '1.0';

    return {
      id: entity.id,
      transfer_id: entity.id,
      userId: entity.user_id,
      user_id: entity.user_id,
      beneficiaryId: entity.beneficiary_id,
      beneficiary_id: entity.beneficiary_id,
      beneficiaryName,
      beneficiary_name: beneficiaryName,
      sourceCurrency: entity.source_currency,
      source_currency: entity.source_currency,
      targetCurrency: entity.target_currency,
      target_currency: entity.target_currency,
      currency: entity.source_currency,
      amountCents: amountStr,
      amount_cents: Number(amountStr),
      feeCents: feeStr,
      fee_cents: Number(feeStr),
      targetAmountCents: targetStr,
      target_amount_cents: Number(targetStr),
      exchangeRate: rateStr,
      exchange_rate: Number(rateStr),
      status: entity.status,
      reference: entity.reference || null,
      idempotencyKey: entity.idempotency_key || null,
      idempotency_key: entity.idempotency_key || null,
      createdAt,
      created_at: createdAt,
      updatedAt,
      updated_at: updatedAt
    };
  }
}
