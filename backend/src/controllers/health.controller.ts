import type { Request, Response } from 'express';
import { pingDatabase } from '../config/database';
import { env } from '../config/env';
import { asyncHandler } from '../utils/asyncHandler';

export const getHealthStatus = asyncHandler(async (_req: Request, res: Response) => {
  const dbStatus = await pingDatabase();
  const isHealthy = dbStatus.connected;

  res.status(isHealthy ? 200 : 503).json({
    success: isHealthy,
    message: isHealthy
      ? 'Electrical Service Manager API is healthy'
      : 'Service degraded: database disconnected',
    data: {
      service: 'electrical-service-manager-api',
      environment: env.NODE_ENV,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      database: dbStatus,
    },
  });
});
