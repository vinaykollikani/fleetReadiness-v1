import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import { randomUUID } from 'crypto';
import authRoutes from './routes/auth';
import assetRoutes from './routes/assets';
import defectRoutes from './routes/defects';
import casesRoutes from './routes/cases';
import workOrdersRoutes from './routes/workOrders';
import techniciansRoutes from './routes/technicians';
import { partsRouter, inventoryRouter } from './routes/inventory';
import notificationsRoutes from './routes/notifications';
import auditLogRoutes from './routes/auditLog';
import documentsRoutes from './routes/documents';
import locationsRoutes from './routes/locations';
import organizationsRoutes from './routes/organizations';
import usersRoutes from './routes/users';
import photosRoutes from './routes/photos';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { apiLimiter, authLimiter } from './middleware/rateLimiting';
import { requestContext, resolveClientIp } from './utils/requestContext';
import logger from './utils/logger';

const app = express();

// Behind a reverse proxy (Railway, Render, Cloudflare) the socket address is the
// proxy's. This makes req.ip and the rate limiters read X-Forwarded-For instead.
app.set('trust proxy', 1);

// Security headers first, so they apply even to responses from middleware that
// short-circuits later in the chain (rate limiter 429s, CORS preflight rejections).
app.use(helmet());

const corsOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3001').split(',').map((origin) => origin.trim());

app.use(cors({ origin: corsOrigins, credentials: true }));

app.use(
  // Generics pinned explicitly: pino-http otherwise infers its CustomLevels parameter
  // from customLogLevel's return type, which then no longer matches our plain Logger.
  pinoHttp<Request, Response, never>({
    logger,
    genReqId: (req) => (req.headers['x-request-id'] as string) || randomUUID(),
    customLogLevel: (req, res, err) => {
      if (err || res.statusCode >= 500) return 'error';
      if (res.statusCode >= 400) return 'warn';
      return 'info';
    },
    customSuccessMessage: (req, res) => `${req.method} ${req.url} ${res.statusCode}`,
    autoLogging: {
      // Health checks are polled constantly by the platform; logging them buries everything else.
      ignore: (req) => req.url === '/health',
    },
    redact: {
      paths: ['req.headers.authorization', 'req.headers.cookie', 'req.headers["x-internal-service"]'],
      remove: true,
    },
  })
);

// Makes the client IP and request id available to the service layer (audit_log.ip_address)
// without threading them through every function signature.
app.use((req: Request, res: Response, next: NextFunction) => {
  const clientIp = resolveClientIp(req.headers as Record<string, unknown>, req.socket.remoteAddress);
  requestContext.run({ clientIp, requestId: String(req.id ?? '') }, next);
});

app.use(express.json());

app.use('/api/v1/auth', authLimiter, authRoutes);
app.use('/api/v1', apiLimiter);

app.use('/api/v1/assets', assetRoutes);
app.use('/api/v1/defects', defectRoutes);
app.use('/api/v1/cases', casesRoutes);
app.use('/api/v1/work-orders', workOrdersRoutes);
app.use('/api/v1/technicians', techniciansRoutes);
app.use('/api/v1/parts', partsRouter);
app.use('/api/v1/inventory', inventoryRouter);
app.use('/api/v1/notifications', notificationsRoutes);
app.use('/api/v1/audit-log', auditLogRoutes);
app.use('/api/v1/documents', documentsRoutes);
app.use('/api/v1/locations', locationsRoutes);
app.use('/api/v1/organizations', organizationsRoutes);
app.use('/api/v1/users', usersRoutes);
app.use('/api/v1/photos', photosRoutes);

app.get('/health', (req: Request, res: Response) => {
  res.json({
    status: 'OK',
    message: 'Fleet Readiness API is running',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
  });
});

app.get('/api/v1', (req: Request, res: Response) => {
  res.json({
    message: 'Fleet Readiness Platform API v1',
    endpoints: {
      health: '/health',
      auth: '/api/v1/auth',
      assets: '/api/v1/assets',
      defects: '/api/v1/defects',
      cases: '/api/v1/cases',
      workOrders: '/api/v1/work-orders',
      technicians: '/api/v1/technicians',
      parts: '/api/v1/parts',
      inventory: '/api/v1/inventory',
      notifications: '/api/v1/notifications',
      auditLog: '/api/v1/audit-log',
      documents: '/api/v1/documents',
      locations: '/api/v1/locations',
      organizations: '/api/v1/organizations',
      users: '/api/v1/users',
      photos: '/api/v1/photos',
    },
  });
});

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
