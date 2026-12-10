import { connectDatabase, disconnectDatabase } from '../config/database';
import { env } from '../config/env';
import { User } from '../models';

async function seedAdmin(): Promise<void> {
  await connectDatabase();

  try {
    const existingAdmin = await User.findOne({
      $or: [
        { email: env.ADMIN_DEFAULT_EMAIL.toLowerCase().trim() },
        { singletonKey: 'PRIMARY_ADMIN' },
      ],
    });

    if (existingAdmin) {
      console.log(`[Seed] Admin account already exists: ${existingAdmin.email}`);
      return;
    }

    const admin = await User.create({
      name: env.ADMIN_DEFAULT_NAME,
      email: env.ADMIN_DEFAULT_EMAIL,
      passwordHash: env.ADMIN_DEFAULT_PASSWORD,
      role: 'admin',
      singletonKey: 'PRIMARY_ADMIN',
      isActive: true,
    });

    console.log(`[Seed] Created primary admin account: ${admin.email}`);
  } finally {
    await disconnectDatabase();
  }
}

seedAdmin().catch((error) => {
  console.error('[Seed] Failed to seed admin account:', error);
  process.exit(1);
});
