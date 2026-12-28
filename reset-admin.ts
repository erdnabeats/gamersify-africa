import argon2 from 'argon2';
import { db } from './backend/lib/prisma-db';
import { TABLES } from './backend/schema';

async function main() {
  const email = String(process.env.RESET_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.RESET_ADMIN_PASSWORD || '';

  if (!email || !password) {
    throw new Error('Set RESET_ADMIN_EMAIL and RESET_ADMIN_PASSWORD before running this script.');
  }

  if (password.length < 12) {
    throw new Error('Password must be at least 12 characters.');
  }

  const users = await db.list(TABLES.adminUsers, { limit: 100 });

  const user = users.items.find(
    (u: any) => String(u.email).toLowerCase() === email
  );

  if (!user) {
    throw new Error(`Admin user not found: ${email}`);
  }

  const passwordHash = await argon2.hash(password);

  await db.update(TABLES.adminUsers, [
    {
      id: user.id,
      record: {
        ...user,
        passwordHash,
        active: true,
        updatedAt: new Date().toISOString(),
      },
    },
  ]);

  console.log(`Password reset successfully for ${email}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
