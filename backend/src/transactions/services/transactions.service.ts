import { Injectable, Inject } from '@nestjs/common';
import { PG_POOL } from '../../database/database.module.js';
import {
  PaginatedTransactionsDto,
  TransactionResponseDto,
  formatTransactionRow
} from '../dto/transaction-response.dto.js';
import { TransactionQueryFilters } from '../dto/transaction-query.dto.js';

@Injectable()
export class TransactionsService {
  constructor(@Inject(PG_POOL) private readonly pool: any) {}

  private getCteSql(): string {
    return `
      WITH user_deposits AS (
        SELECT
          j.id::text AS id,
          'DEPOSIT' AS type,
          'INCOMING' AS direction,
          p.currency::text AS currency,
          p.amount_cents::text AS amount_cents,
          '0' AS fee_cents,
          'COMPLETED' AS status,
          j.description AS description,
          j.transaction_ref AS reference,
          j.timestamp AS created_at,
          jsonb_build_object(
            'transactionRef', j.transaction_ref,
            'depositRef', j.transaction_ref
          ) AS metadata
        FROM ledger_journal_entries j
        JOIN ledger_postings p ON p.journal_entry_id = j.id
        JOIN ledger_accounts a ON p.account_id = a.id
        WHERE j.type = 'DEPOSIT'
          AND p.direction = 'CREDIT'
          AND a.type = 'LIABILITY'
          AND a.code LIKE ('LIABILITY:USER:' || $1::text || ':%')
      ),
      user_exchanges AS (
        SELECT
          q.id::text AS id,
          'EXCHANGE' AS type,
          'OUTGOING' AS direction,
          q.from_currency::text AS currency,
          q.source_amount_cents::text AS amount_cents,
          q.fee_cents::text AS fee_cents,
          'COMPLETED' AS status,
          ('Converted ' || q.from_currency || ' to ' || q.to_currency) AS description,
          q.id::text AS reference,
          q.created_at AS created_at,
          jsonb_build_object(
            'fromCurrency', q.from_currency::text,
            'toCurrency', q.to_currency::text,
            'sourceAmountCents', q.source_amount_cents::text,
            'targetAmountCents', q.target_amount_cents::text,
            'exchangeRate', q.exchange_rate::text,
            'feeCents', q.fee_cents::text
          ) AS metadata
        FROM exchange_quotes q
        WHERE q.user_id = $1::uuid AND q.used = true
      ),
      user_outbound_transfers AS (
        SELECT
          t.id::text AS id,
          'TRANSFER' AS type,
          'OUTGOING' AS direction,
          t.source_currency::text AS currency,
          t.source_amount_cents::text AS amount_cents,
          t.fee_cents::text AS fee_cents,
          t.status::text AS status,
          COALESCE(t.reference, 'Transfer to ' || b.name) AS description,
          t.reference AS reference,
          t.created_at AS created_at,
          jsonb_build_object(
            'beneficiaryId', b.id,
            'counterpartyName', b.name,
            'counterpartyType', b.type,
            'counterpartyIdentifier', b.account_identifier,
            'targetCurrency', t.target_currency::text,
            'targetAmountCents', t.target_amount_cents::text
          ) AS metadata
        FROM transfers t
        JOIN beneficiaries b ON t.beneficiary_id = b.id
        WHERE t.user_id = $1::uuid
      ),
      user_inbound_transfers AS (
        SELECT
          t.id::text AS id,
          'TRANSFER' AS type,
          'INCOMING' AS direction,
          t.target_currency::text AS currency,
          t.target_amount_cents::text AS amount_cents,
          '0' AS fee_cents,
          t.status::text AS status,
          ('Received from ' || u.full_name) AS description,
          t.reference AS reference,
          t.created_at AS created_at,
          jsonb_build_object(
            'counterpartyName', u.full_name,
            'counterpartyType', 'INTERNAL',
            'counterpartyEmail', u.email,
            'sourceCurrency', t.source_currency::text,
            'sourceAmountCents', t.source_amount_cents::text
          ) AS metadata
        FROM transfers t
        JOIN users u ON t.user_id = u.id
        JOIN beneficiaries b ON t.beneficiary_id = b.id
        WHERE b.type = 'INTERNAL'
          AND (b.account_identifier = $1::text OR b.account_identifier = (SELECT email FROM users WHERE id = $1::uuid))
          AND t.user_id != $1::uuid
          AND t.status IN ('COMPLETED', 'REVERSED')
      ),
      all_transactions AS (
        SELECT * FROM user_deposits
        UNION ALL
        SELECT * FROM user_exchanges
        UNION ALL
        SELECT * FROM user_outbound_transfers
        UNION ALL
        SELECT * FROM user_inbound_transfers
      )
    `;
  }

  async listTransactions(
    userId: string,
    filters: TransactionQueryFilters = {}
  ): Promise<PaginatedTransactionsDto> {
    const limit = Math.min(Math.max(Number(filters.limit) || 20, 1), 100);
    const offset = Math.max(Number(filters.offset) || 0, 0);

    const values: any[] = [userId];
    let paramIndex = 2;
    const whereClauses: string[] = [];

    if (filters.type && typeof filters.type === 'string') {
      const typeUpper = filters.type.trim().toUpperCase();
      if (['DEPOSIT', 'EXCHANGE', 'TRANSFER'].includes(typeUpper)) {
        whereClauses.push(`tx.type = $${paramIndex++}`);
        values.push(typeUpper);
      } else if (typeUpper === 'TRANSFER_OUT') {
        whereClauses.push(`tx.type = 'TRANSFER' AND tx.direction = 'OUTGOING'`);
      } else if (typeUpper === 'TRANSFER_IN') {
        whereClauses.push(`tx.type = 'TRANSFER' AND tx.direction = 'INCOMING'`);
      }
    }

    if (filters.direction && typeof filters.direction === 'string') {
      const dirUpper = filters.direction.trim().toUpperCase();
      if (['INCOMING', 'OUTGOING'].includes(dirUpper)) {
        whereClauses.push(`tx.direction = $${paramIndex++}`);
        values.push(dirUpper);
      }
    }

    if (filters.currency && typeof filters.currency === 'string') {
      const curr = filters.currency.trim().toUpperCase();
      whereClauses.push(`(tx.currency = $${paramIndex} OR (tx.type = 'EXCHANGE' AND tx.metadata->>'toCurrency' = $${paramIndex}))`);
      values.push(curr);
      paramIndex++;
    }

    if (filters.status && typeof filters.status === 'string') {
      whereClauses.push(`tx.status = $${paramIndex++}`);
      values.push(filters.status.trim().toUpperCase());
    }

    if (filters.from) {
      whereClauses.push(`tx.created_at >= $${paramIndex++}::timestamptz`);
      values.push(new Date(filters.from).toISOString());
    }

    if (filters.to) {
      whereClauses.push(`tx.created_at <= $${paramIndex++}::timestamptz`);
      values.push(new Date(filters.to).toISOString());
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const cte = this.getCteSql();

    // 1. Fetch total count
    const countSql = `${cte} SELECT COUNT(*)::int AS count FROM all_transactions tx ${whereSql};`;
    const countRes = await this.pool.query(countSql, values);
    const total = Number(countRes.rows[0]?.count || 0);

    // 2. Fetch paginated rows with newest-first and deterministic tiebreaker
    const rowsValues = [...values, limit, offset];
    const limitIdx = paramIndex++;
    const offsetIdx = paramIndex++;
    const dataSql = `${cte} SELECT * FROM all_transactions tx ${whereSql} ORDER BY tx.created_at DESC, tx.id DESC LIMIT $${limitIdx} OFFSET $${offsetIdx};`;
    const rowsRes = await this.pool.query(dataSql, rowsValues);

    const transactions = rowsRes.rows.map(formatTransactionRow);

    return {
      transactions,
      pagination: {
        total,
        limit,
        offset,
        hasMore: offset + transactions.length < total
      }
    };
  }

  async getTransactionById(userId: string, transactionId: string): Promise<TransactionResponseDto> {
    const cte = this.getCteSql();
    const sql = `${cte} SELECT * FROM all_transactions tx WHERE tx.id = $2 LIMIT 1;`;
    const res = await this.pool.query(sql, [userId, transactionId]);

    if (res.rows.length === 0) {
      const err: any = new Error('NOT_FOUND: Transaction not found');
      err.statusCode = 404;
      throw err;
    }

    return formatTransactionRow(res.rows[0]);
  }
}
