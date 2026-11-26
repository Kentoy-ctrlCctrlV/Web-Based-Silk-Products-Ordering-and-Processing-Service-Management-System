import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const adminAccountsSchema = z.array(z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
})).min(1).max(20).superRefine((accounts, context) => {
  const emails = accounts.map((account) => account.email.toLowerCase());
  if (new Set(emails).size !== emails.length) {
    context.addIssue({ code: 'custom', message: 'Administrator emails must be unique.' });
  }
});

async function main(): Promise<void> {
  const rawAccounts = process.env.ADMIN_ACCOUNTS_JSON;
  if (!rawAccounts) {
    throw new Error('Set ADMIN_ACCOUNTS_JSON in your ignored .env file before provisioning administrator accounts.');
  }

  let input: unknown;
  try {
    input = JSON.parse(rawAccounts);
  } catch {
    throw new Error('ADMIN_ACCOUNTS_JSON must contain a valid JSON array.');
  }
  const parsed = adminAccountsSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(`Invalid administrator configuration: ${parsed.error.issues.map((issue) => issue.message).join(' ')}`);
  }

  const { db, provisionAdminAccount } = await import('./store');
  const provision = db.transaction(() => {
    for (const account of parsed.data) {
      provisionAdminAccount({
        name: account.name,
        email: account.email.toLowerCase(),
        passwordHash: bcrypt.hashSync(account.password, 12),
      });
    }
  });
  provision();
  console.log(`Provisioned ${parsed.data.length} administrator accounts with hashed passwords.`);
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Administrator provisioning failed.');
  process.exitCode = 1;
});
