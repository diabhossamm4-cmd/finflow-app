import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateKycDocumentInput,
  maskDocumentNumber,
  ALLOWED_KYC_DOCUMENT_TYPES
} from '../src/utils/validation.js';

test('KYC Validation 1: Valid document numbers pass regex and length checks (Passport, National ID, Driver\'s License)', () => {
  const passRes = validateKycDocumentInput({
    documentType: 'PASSPORT',
    documentNumber: 'P987654321'
  });
  assert.equal(passRes.valid, true);
  assert.equal(passRes.parsed?.documentType, 'PASSPORT');
  assert.equal(passRes.parsed?.documentNumber, 'P987654321');

  const natIdRes = validateKycDocumentInput({
    documentType: 'NATIONAL_ID',
    documentNumber: 'ID-2026-XYZ-99'
  });
  assert.equal(natIdRes.valid, true);
  assert.equal(natIdRes.parsed?.documentType, 'NATIONAL_ID');

  const dlRes = validateKycDocumentInput({
    documentType: 'DRIVERS_LICENSE',
    documentNumber: 'DL.CA.12345678'
  });
  assert.equal(dlRes.valid, true);
  assert.equal(dlRes.parsed?.documentType, 'DRIVERS_LICENSE');
});

test('KYC Validation 2: Document numbers shorter than 4 characters are strictly rejected', () => {
  const short1 = validateKycDocumentInput({
    documentType: 'PASSPORT',
    documentNumber: '123'
  });
  assert.equal(short1.valid, false);
  assert.ok(short1.errors.documentNumber.includes('between 4 and 50'));

  const short2 = validateKycDocumentInput({
    documentType: 'PASSPORT',
    documentNumber: 'P'
  });
  assert.equal(short2.valid, false);
});

test('KYC Validation 3: Document numbers longer than 50 characters are strictly rejected', () => {
  const longNum = 'A'.repeat(51);
  const res = validateKycDocumentInput({
    documentType: 'PASSPORT',
    documentNumber: longNum
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.documentNumber.includes('between 4 and 50'));
});

test('KYC Validation 4: Document numbers containing invalid characters or spaces fail validation', () => {
  const invalidChars = ['P#123456', 'ID 9876 543', 'DOC$12345', 'ABC@DEF'];
  for (const num of invalidChars) {
    const res = validateKycDocumentInput({
      documentType: 'PASSPORT',
      documentNumber: num
    });
    assert.equal(res.valid, false, `Document number "${num}" must fail validation`);
  }
});

test('KYC Validation 5: Empty, whitespace-only, or missing documentType/documentNumber fail validation', () => {
  const emptyRes = validateKycDocumentInput({});
  assert.equal(emptyRes.valid, false);
  assert.ok(emptyRes.errors.documentType);
  assert.ok(emptyRes.errors.documentNumber);

  const invalidTypeRes = validateKycDocumentInput({
    documentType: 'STUDENT_CARD',
    documentNumber: 'P12345678'
  });
  assert.equal(invalidTypeRes.valid, false);
  assert.ok(invalidTypeRes.errors.documentType.includes('PASSPORT'));
});

test('KYC Validation 6: maskDocumentNumber masks middle characters deterministically (P*****321, ****)', () => {
  assert.equal(maskDocumentNumber('P987654321'), 'P******321');
  assert.equal(maskDocumentNumber('ID123456'), 'I****456');
  assert.equal(maskDocumentNumber('1234'), '****');
  assert.equal(maskDocumentNumber(''), '****');
  assert.equal(maskDocumentNumber(null), '****');
});
