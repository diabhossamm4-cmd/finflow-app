/**
 * Beneficiary Response DTO (ESM JS)
 * Guarantees zero sensitive data exposure and provides both camelCase and snake_case properties
 * for seamless compatibility with Phase 1 frontend/tests and modern Phase 2 DTOs.
 */
export class BeneficiaryResponseDto {
  static fromEntity(entity) {
    const createdAt = entity.created_at instanceof Date ? entity.created_at.toISOString() : String(entity.created_at);
    const updatedAt = entity.updated_at instanceof Date ? entity.updated_at.toISOString() : (entity.updated_at ? String(entity.updated_at) : createdAt);
    const bankName = entity.bank_name !== undefined ? entity.bank_name : (entity.bankName || null);

    return {
      id: entity.id,
      userId: entity.user_id || entity.userId,
      user_id: entity.user_id || entity.userId,
      name: entity.name,
      type: entity.type || 'BANK',
      accountIdentifier: entity.account_identifier || entity.accountIdentifier,
      account_identifier: entity.account_identifier || entity.accountIdentifier,
      country: entity.country,
      currency: entity.currency,
      bankName: bankName,
      bank_name: bankName,
      status: entity.status,
      createdAt,
      created_at: createdAt,
      updatedAt,
      updated_at: updatedAt
    };
  }
}
