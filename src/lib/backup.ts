import { z } from 'zod';
import { db } from '../db/db';

const BackupPayloadSchema = z.object({
  version: z.number(),
  exportedAt: z.string(),
  app: z.literal('PaymentPocket'),
  data: z.object({
    households: z.array(z.any()),
    members: z.array(z.any()),
    loans: z.array(z.any()),
    loanRateHistory: z.array(z.any()).optional().default([]),
    paymentRecords: z.array(z.any()),
    extraPrincipalPayments: z.array(z.any()).optional().default([]),
    payoffScenarios: z.array(z.any()).optional().default([]),
    revolvingAccounts: z.array(z.any()).optional().default([]),
    revolvingPayments: z.array(z.any()).optional().default([]),
    settings: z.array(z.any()).optional().default([]),
  }),
});

export type BackupPayload = z.infer<typeof BackupPayloadSchema>;

export async function exportDatabaseToJSON(): Promise<string> {
  const payload: BackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    app: 'PaymentPocket',
    data: {
      households: await db.households.toArray(),
      members: await db.members.toArray(),
      loans: await db.loans.toArray(),
      loanRateHistory: await db.loanRateHistory.toArray(),
      paymentRecords: await db.paymentRecords.toArray(),
      extraPrincipalPayments: await db.extraPrincipalPayments.toArray(),
      payoffScenarios: await db.payoffScenarios.toArray(),
      revolvingAccounts: await db.revolvingAccounts.toArray(),
      revolvingPayments: await db.revolvingPayments.toArray(),
      settings: await db.settings.toArray(),
    },
  };
  return JSON.stringify(payload, null, 2);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations: 150000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function exportEncryptedBackup(passphrase: string): Promise<string> {
  const plainJson = await exportDatabaseToJSON();
  const enc = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    enc.encode(plainJson)
  );
  return JSON.stringify(
    {
      app: 'PaymentPocket',
      encrypted: true,
      alg: 'AES-GCM-256',
      kdf: 'PBKDF2-SHA256',
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
      ciphertext: bytesToBase64(new Uint8Array(cipherBuffer)),
    },
    null,
    2
  );
}

export async function parseAndValidateBackup(
  rawText: string,
  passphrase?: string
): Promise<BackupPayload> {
  const parsed = JSON.parse(rawText);
  if (parsed && parsed.encrypted === true) {
    if (!passphrase) {
      throw new Error('PASSPHRASE_REQUIRED');
    }
    const salt = base64ToBytes(parsed.salt);
    const iv = base64ToBytes(parsed.iv);
    const ciphertext = base64ToBytes(parsed.ciphertext);
    const key = await deriveKey(passphrase, salt);
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as unknown as BufferSource },
      key,
      ciphertext as unknown as BufferSource
    );
    const dec = new TextDecoder();
    const inner = JSON.parse(dec.decode(plainBuffer));
    return BackupPayloadSchema.parse(inner);
  }
  return BackupPayloadSchema.parse(parsed);
}

export async function restoreDatabaseFromBackup(
  payload: BackupPayload,
  mode: 'merge' | 'replace'
): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.households,
      db.members,
      db.loans,
      db.loanRateHistory,
      db.paymentRecords,
      db.extraPrincipalPayments,
      db.payoffScenarios,
      db.revolvingAccounts,
      db.revolvingPayments,
      db.settings,
    ],
    async () => {
      if (mode === 'replace') {
        await db.households.clear();
        await db.members.clear();
        await db.loans.clear();
        await db.loanRateHistory.clear();
        await db.paymentRecords.clear();
        await db.extraPrincipalPayments.clear();
        await db.payoffScenarios.clear();
        await db.revolvingAccounts.clear();
        await db.revolvingPayments.clear();
      }
      if (payload.data.households.length)
        await db.households.bulkPut(payload.data.households);
      if (payload.data.members.length)
        await db.members.bulkPut(payload.data.members);
      if (payload.data.loans.length) await db.loans.bulkPut(payload.data.loans);
      if (payload.data.loanRateHistory.length)
        await db.loanRateHistory.bulkPut(payload.data.loanRateHistory);
      if (payload.data.paymentRecords.length)
        await db.paymentRecords.bulkPut(payload.data.paymentRecords);
      if (payload.data.extraPrincipalPayments.length)
        await db.extraPrincipalPayments.bulkPut(
          payload.data.extraPrincipalPayments
        );
      if (payload.data.payoffScenarios.length)
        await db.payoffScenarios.bulkPut(payload.data.payoffScenarios);
      if (payload.data.revolvingAccounts.length)
        await db.revolvingAccounts.bulkPut(payload.data.revolvingAccounts);
      if (payload.data.revolvingPayments.length)
        await db.revolvingPayments.bulkPut(payload.data.revolvingPayments);
      if (mode === 'replace' && payload.data.settings.length) {
        await db.settings.bulkPut(payload.data.settings);
      }
    }
  );
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = 'application/json'
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function arrayToCSV(headers: string[], rows: (string | number)[][]): string {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  return [
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ].join('\n');
}
