import { Router, Request, Response, NextFunction } from 'express';
import Joi, { ObjectSchema } from 'joi';
import * as inventoryService from '../services/inventory.service';
import { AppError } from '../middleware/errorHandler';
import { multiTenant, requireRoles } from '../middleware/multiTenant';
import { AdjustmentType, StockStatus, TransactionType } from '../types/inventory';

const partsRouter = Router();
const inventoryRouter = Router();

const CREATE_PART_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor'];
// Spec scopes this one more tightly than other "manage" endpoints — manager/admin
// only, no supervisor — since adjustments directly rewrite tracked stock levels.
const ADJUST_ROLES = ['admin', 'fleet_manager'];
// Technicians consume/reserve parts against their own work orders as part of the job.
const RESERVE_CONSUME_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor', 'technician'];

const STOCK_STATUSES = ['out_of_stock', 'low_stock', 'in_stock'];
const TRANSACTION_TYPES: TransactionType[] = ['receive', 'reserve', 'consume', 'return', 'adjust', 'damage', 'dispose'];
const ADJUSTMENT_TYPES: AdjustmentType[] = ['add', 'remove', 'damage', 'dispose'];

const createPartSchema = Joi.object({
  part_number: Joi.string().trim().min(1).max(255).required(),
  name: Joi.string().trim().min(1).max(255).required(),
  category: Joi.string().trim().min(1).max(255).required(),
  manufacturer: Joi.string().trim().max(255).allow(null, ''),
  unit_cost: Joi.number().min(0).required(),
  reorder_threshold: Joi.number().integer().min(0),
  reorder_quantity: Joi.number().integer().min(0),
  sku: Joi.string().trim().max(255),
  description: Joi.string().trim().max(5000).allow(null, ''),
  supplier_id: Joi.string().guid(),
  lead_time_days: Joi.number().integer().min(0),
  location_id: Joi.string().guid(),
});

const listPartsQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  category: Joi.string().trim().max(255),
  manufacturer: Joi.string().trim().max(255),
  supplier_id: Joi.string().guid(),
  location_id: Joi.string().guid(),
  low_stock: Joi.boolean(),
  search: Joi.string().trim().max(200),
});

const listInventoryQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  location_id: Joi.string().guid(),
  part_id: Joi.string().guid(),
  stock_status: Joi.string().valid(...STOCK_STATUSES),
});

// location_id is required here (unlike the spec's "?") — a part can be stocked at
// multiple locations, so a reserve/consume/adjust without one is structurally ambiguous.
const reserveSchema = Joi.object({
  part_id: Joi.string().guid().required(),
  quantity: Joi.number().integer().min(1).required(),
  work_order_id: Joi.string().guid().required(),
  location_id: Joi.string().guid().required(),
});

const consumeSchema = reserveSchema;

const adjustSchema = Joi.object({
  part_id: Joi.string().guid().required(),
  quantity: Joi.number().integer().min(1).required(),
  adjustment_type: Joi.string()
    .valid(...ADJUSTMENT_TYPES)
    .required(),
  notes: Joi.string().trim().max(2000).allow(null, ''),
  location_id: Joi.string().guid().required(),
});

const listTransactionsQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  part_id: Joi.string().guid(),
  transaction_type: Joi.string().valid(...TRANSACTION_TYPES),
  work_order_id: Joi.string().guid(),
  date_from: Joi.string().isoDate(),
  date_to: Joi.string().isoDate(),
});

const idParamSchema = Joi.object({ id: Joi.string().guid().required() });

function validate(schema: ObjectSchema, source: 'body' | 'query' | 'params') {
  return (req: Request, res: Response, next: NextFunction): void => {
    const { error, value } = schema.validate(req[source], { abortEarly: false, stripUnknown: true });
    if (error) {
      next(new AppError(error.details.map((d) => d.message).join('; '), 400));
      return;
    }
    Object.assign(req[source], value);
    next();
  };
}

partsRouter.use(multiTenant);

partsRouter.post('/', requireRoles(...CREATE_PART_ROLES), validate(createPartSchema, 'body'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const part = await inventoryService.createPart(req.auth!.organizationId, req.auth!.userId, req.body);
    res.status(201).json({ data: part });
  } catch (err) {
    next(err);
  }
});

partsRouter.get('/', validate(listPartsQuerySchema, 'query'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page, limit, category, manufacturer, supplier_id, location_id, low_stock, search } = req.query as Record<string, string>;
    const result = await inventoryService.getParts(req.auth!.organizationId, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      category,
      manufacturer,
      supplierId: supplier_id,
      locationId: location_id,
      lowStock: low_stock === 'true' || (low_stock as unknown as boolean) === true,
      search,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

partsRouter.get('/:id', validate(idParamSchema, 'params'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const part = await inventoryService.getPartById(req.auth!.organizationId, req.params.id);
    res.status(200).json({ data: part });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.use(multiTenant);

// Static sub-routes must be registered before the (nonexistent here) parameterized
// ones so e.g. "reorder-alerts" is never swallowed by a ":id"-shaped matcher.
inventoryRouter.get('/reorder-alerts', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const alerts = await inventoryService.getReorderAlerts(req.auth!.organizationId);
    res.status(200).json({ data: alerts });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/transactions', validate(listTransactionsQuerySchema, 'query'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page, limit, part_id, transaction_type, work_order_id, date_from, date_to } = req.query as Record<string, string>;
    const result = await inventoryService.getTransactions(req.auth!.organizationId, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      partId: part_id,
      transactionType: transaction_type as TransactionType | undefined,
      workOrderId: work_order_id,
      dateFrom: date_from,
      dateTo: date_to,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

inventoryRouter.post('/reserve', requireRoles(...RESERVE_CONSUME_ROLES), validate(reserveSchema, 'body'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const inventory = await inventoryService.reservePart(req.auth!.organizationId, req.auth!.userId, req.body);
    res.status(200).json({ data: inventory });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.post('/consume', requireRoles(...RESERVE_CONSUME_ROLES), validate(consumeSchema, 'body'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const inventory = await inventoryService.consumePart(req.auth!.organizationId, req.auth!.userId, req.body);
    res.status(200).json({ data: inventory });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.post('/adjust', requireRoles(...ADJUST_ROLES), validate(adjustSchema, 'body'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const inventory = await inventoryService.adjustInventory(req.auth!.organizationId, req.auth!.userId, req.body);
    res.status(200).json({ data: inventory });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/', validate(listInventoryQuerySchema, 'query'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page, limit, location_id, part_id, stock_status } = req.query as Record<string, string>;
    const result = await inventoryService.getInventory(req.auth!.organizationId, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      locationId: location_id,
      partId: part_id,
      stockStatus: stock_status as StockStatus | undefined,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

export { partsRouter, inventoryRouter };
