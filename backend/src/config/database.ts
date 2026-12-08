import mongoose from 'mongoose';
import { env } from './env';

const READY_STATE_LABELS: Record<number, string> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let listenersRegistered = false;

function registerConnectionListeners(): void {
  if (listenersRegistered) {
    return;
  }
  listenersRegistered = true;

  mongoose.connection.on('connected', () => {
    console.log(`[MongoDB] Connected to ${mongoose.connection.name}`);
  });

  mongoose.connection.on('error', (error) => {
    console.error('[MongoDB] Connection error:', error);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('[MongoDB] Disconnected');
  });
}

export async function connectDatabase(): Promise<typeof mongoose> {
  registerConnectionListeners();
  mongoose.set('strictQuery', true);

  return mongoose.connect(env.MONGODB_URI, {
    serverSelectionTimeoutMS: 5000,
    autoIndex: !env.isProduction,
  });
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export async function pingDatabase(): Promise<{
  connected: boolean;
  state: string;
  databaseName: string | null;
  latencyMs: number | null;
}> {
  const readyState = mongoose.connection.readyState;
  const state = READY_STATE_LABELS[readyState] ?? 'unknown';

  if (readyState !== 1 || !mongoose.connection.db) {
    return {
      connected: false,
      state,
      databaseName: null,
      latencyMs: null,
    };
  }

  const start = Date.now();
  await mongoose.connection.db.admin().ping();
  const latencyMs = Date.now() - start;

  return {
    connected: true,
    state,
    databaseName: mongoose.connection.name,
    latencyMs,
  };
}

let cachedSupportsTransactions: boolean | null = null;

export async function supportsTransactions(): Promise<boolean> {
  if (cachedSupportsTransactions !== null) {
    return cachedSupportsTransactions;
  }
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return false;
  }
  try {
    const info = await mongoose.connection.db.admin().command({ hello: 1 });
    cachedSupportsTransactions = Boolean(info.setName || info.msg === 'isdbgrid');
  } catch {
    cachedSupportsTransactions = false;
  }
  return cachedSupportsTransactions;
}

export async function runWithOptionalTransaction<T>(
  operation: (session: mongoose.ClientSession | null) => Promise<T>
): Promise<T> {
  const txSupported = await supportsTransactions();
  if (!txSupported) {
    return operation(null);
  }

  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await operation(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
