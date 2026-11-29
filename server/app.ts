import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  clearSessionCookie,
  createAuthMiddleware,
  createSessionToken,
  setSessionCookie,
  verifyPassword,
  type RequestWithAuth,
} from './auth';
import {
  adjustInventory,
  cancelOrderAndRelease,
  confirmOrderAndReserve,
  convertQuoteToOrder,
  createClient,
  createOpportunity,
  createProduct,
  createQuote,
  createShipment,
  deliverOrder,
  dispatchOrder,
  DomainError,
  getScopedDataset,
  markAllNotificationsRead,
  moveOpportunityStage,
  prepareOrder,
  submitB2BQuoteRequest,
  updateQuoteStatus,
} from './engine';
import { isDemoModeEnabled, seedDemoDatabase } from './seed';
import type { UserRole } from './types';

export function createApp(db: DatabaseSync) {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  const requireAuth = createAuthMiddleware(db);

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'el-panol-360-api',
      demoMode: isDemoModeEnabled(),
      timezone: 'America/Lima',
    });
  });

  // Auth endpoints
  app.post('/api/auth/login', (req: Request, res: Response, next: NextFunction) => {
    try {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const password = String(req.body?.password ?? '');
      if (!email || !password) {
        throw new DomainError(400, 'VALIDATION_ERROR', 'Ingresa tu correo y contraseña.');
      }

      const row = db
        .prepare('SELECT id, email, password_hash, full_name, role, client_id, is_active FROM users WHERE lower(email) = ?')
        .get(email) as
        | {
            id: string;
            email: string;
            password_hash: string;
            full_name: string;
            role: UserRole;
            client_id: string | null;
            is_active: number;
          }
        | undefined;

      if (!row || row.is_active !== 1 || !verifyPassword(password, row.password_hash)) {
        throw new DomainError(401, 'INVALID_CREDENTIALS', 'Credenciales inválidas. Verifica tu correo y contraseña.');
      }

      const token = createSessionToken(row.id);
      setSessionCookie(res, token);

      res.json({
        user: {
          id: row.id,
          email: row.email,
          fullName: row.full_name,
          role: row.role,
          clientId: row.client_id,
        },
        token,
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/logout', (_req: Request, res: Response) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: RequestWithAuth, res: Response) => {
    res.json({ user: req.authUser });
  });

  // Scoped Dataset
  app.get('/api/dataset', requireAuth, (req: RequestWithAuth, res: Response, next: NextFunction) => {
    try {
      const dataset = getScopedDataset(db, req.authUser!);
      res.json(dataset);
    } catch (err) {
      next(err);
    }
  });

  // Order detail endpoint (strictly enforces client isolation)
  app.get('/api/orders/:id', requireAuth, (req: RequestWithAuth, res: Response, next: NextFunction) => {
    try {
      const dataset = getScopedDataset(db, req.authUser!);
      const rawOrder = db.prepare('SELECT id, client_id FROM orders WHERE id = ?').get(String(req.params.id)) as
        | { id: string; client_id: string }
        | undefined;
      if (!rawOrder) {
        throw new DomainError(404, 'NOT_FOUND', 'Pedido no encontrado.');
      }
      if (req.authUser!.role === 'cliente_b2b' && rawOrder.client_id !== req.authUser!.clientId) {
        throw new DomainError(403, 'FORBIDDEN', 'No tienes permiso para acceder a pedidos de otra empresa.');
      }
      const order = dataset.orders.find((o) => o.id === rawOrder.id);
      res.json(order);
    } catch (err) {
      next(err);
    }
  });

  // Inventory
  app.post('/api/products', requireAuth, (req: RequestWithAuth, res: Response, next: NextFunction) => {
    try {
      const result = createProduct(db, req.authUser!, req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/products/:id/adjust', requireAuth, (req: RequestWithAuth, res: Response, next: NextFunction) => {
    try {
      const result = adjustInventory(
        db,
        req.authUser!,
        String(req.params.id),
        req.body?.delta,
        req.body?.reason,
        req.body?.idempotencyKey
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Clients
  app.post('/api/clients', requireAuth, (req: RequestWithAuth, res: Response, next: NextFunction) => {
    try {
      const result = createClient(db, req.authUser!, req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  // CRM
  app.post('/api/opportunities', requireAuth, (req: RequestWithAuth, res: Response, next: NextFunction) => {
    try {
      const result = createOpportunity(db, req.authUser!, req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/opportunities/:id/stage', requireAuth, (req: RequestWithAuth, res: Response, next: NextFunction) => {
    try {
      moveOpportunityStage(db, req.authUser!, String(req.params.id), req.body?.stage);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  // Quotes & B2B RFQ
  app.post('/api/quotes', requireAuth, (req: RequestWithAuth, res: Response, next: NextFunction) => {
    try {
      const result = createQuote(db, req.authUser!, req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/quotes/:id/status', requireAuth, (req: RequestWithAuth, res: Response, next: NextFunction) => {
    try {
      updateQuoteStatus(db, req.authUser!, String(req.params.id), req.body?.status);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/quotes/:id/convert', requireAuth, (req: RequestWithAuth, res: Response, next: NextFunction) => {
    try {
      const result = convertQuoteToOrder(db, req.authUser!, String(req.params.id), req.body);
      res.status(result.idempotent ? 200 : 201).json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/b2b/rfq', requireAuth, (req: RequestWithAuth, res: Response, next: NextFunction) => {
    try {
      const result = submitB2BQuoteRequest(db, req.authUser!, req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  // Orders Transactional Engine
  app.post('/api/orders/:id/confirm', requireAuth, (req: RequestWithAuth, res: Response, next: NextFunction) => {
    try {
      const result = confirmOrderAndReserve(db, req.authUser!, String(req.params.id), req.body?.note);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/orders/:id/prepare', requireAuth, (req: RequestWithAuth, res: Response, next: NextFunction) => {
    try {
      const result = prepareOrder(db, req.authUser!, String(req.params.id), req.body?.note);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/orders/:id/dispatch', requireAuth, (req: RequestWithAuth, res: Response, next: NextFunction) => {
    try {
      const result = dispatchOrder(db, req.authUser!, String(req.params.id), req.body?.note);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/orders/:id/deliver', requireAuth, (req: RequestWithAuth, res: Response, next: NextFunction) => {
    try {
      const result = deliverOrder(
        db,
        req.authUser!,
        String(req.params.id),
        req.body?.actualDeliveryDate,
        req.body?.note
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/orders/:id/cancel', requireAuth, (req: RequestWithAuth, res: Response, next: NextFunction) => {
    try {
      const result = cancelOrderAndRelease(db, req.authUser!, String(req.params.id), req.body?.note);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Imports
  app.post('/api/shipments', requireAuth, (req: RequestWithAuth, res: Response, next: NextFunction) => {
    try {
      const result = createShipment(db, req.authUser!, req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  // Notifications
  app.post('/api/notifications/read-all', requireAuth, (req: RequestWithAuth, res: Response, next: NextFunction) => {
    try {
      markAllNotificationsRead(db, req.authUser!);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  // Demo Reset (strictly disabled in production)
  app.post('/api/demo/reset', requireAuth, (req: RequestWithAuth, res: Response, next: NextFunction) => {
    try {
      if (!isDemoModeEnabled() || process.env.APP_ENV === 'production') {
        throw new DomainError(403, 'DEMO_DISABLED', 'El reinicio de datos demo está deshabilitado en producción.');
      }
      if (req.authUser!.role !== 'admin') {
        throw new DomainError(403, 'FORBIDDEN', 'Solo Administración puede restablecer los datos de demostración.');
      }
      seedDemoDatabase(db, { forceReset: true });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  // Static production frontend serving
  if (process.env.SERVE_STATIC === 'true') {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.use((req: Request, res: Response, next: NextFunction) => {
        if (req.path.startsWith('/api')) {
          next();
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  // Error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof DomainError) {
      res.status(err.statusCode).json({ error: { code: err.code, message: err.message } });
      return;
    }
    const msg = err instanceof Error ? err.message : 'Error interno del servidor.';
    if (msg.includes('UNIQUE constraint') || msg.includes('CHECK constraint')) {
      res.status(409).json({
        error: { code: 'CONSTRAINT_VIOLATION', message: `Restricción de integridad violada: ${msg}` },
      });
      return;
    }
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: msg } });
  });

  return app;
}
