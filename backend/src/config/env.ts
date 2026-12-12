import path from 'path';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z
    .string()
    .trim()
    .min(1, 'MONGODB_URI is required')
    .refine(
      (uri) => uri.startsWith('mongodb://') || uri.startsWith('mongodb+srv://'),
      'MONGODB_URI must start with mongodb:// or mongodb+srv://'
    ),
  JWT_SECRET: z
    .string()
    .min(32, 'JWT_SECRET must be at least 32 characters long for security'),
  JWT_EXPIRES_IN: z.string().trim().min(1).default('7d'),
  COOKIE_NAME: z.string().trim().min(1).default('esm_access_token'),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(10).max(14).default(12),
  CORS_ORIGIN: z.string().default('http://localhost:5173,http://localhost:8081'),
  ADMIN_DEFAULT_NAME: z.string().trim().min(2).default('Business Admin'),
  ADMIN_DEFAULT_EMAIL: z.string().trim().email().default('admin@electricalservice.local'),
  ADMIN_DEFAULT_PASSWORD: z.string().min(8).default('Admin@123456'),
  BUSINESS_NAME: z.string().trim().min(2).default('VoltCare Electrical Services'),
  BUSINESS_PHONE: z.string().trim().default('+91 98765 43210'),
  BUSINESS_ADDRESS: z.string().trim().default('Electrical Repair & Maintenance Center'),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error('Invalid environment variables:', parsedEnv.error.flatten().fieldErrors);
  process.exit(1);
}

const raw = parsedEnv.data;

export const env = {
  ...raw,
  isProduction: raw.NODE_ENV === 'production',
  isDevelopment: raw.NODE_ENV === 'development',
  corsOrigins: raw.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean),
} as const;
