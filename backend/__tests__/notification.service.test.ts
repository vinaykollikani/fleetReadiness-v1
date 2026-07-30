jest.mock('../src/config/database');
jest.mock('../src/config/email');

import db from '../src/config/database';
import { sendEmail } from '../src/config/email';
import * as notificationService from '../src/services/notification.service';

const mockSendEmail = sendEmail as jest.Mock;

const ORG_ID = 'org-1';
const USER_ID = 'user-1';
const NOTIFICATION_ID = 'notif-1';

const BASE_NOTIFICATION = {
  id: NOTIFICATION_ID,
  organization_id: ORG_ID,
  user_id: USER_ID,
  type: 'case_assigned',
  title: 'New case assigned: MAINT-2026-000001',
  body: 'Drone #1 - Repair (Priority: high)',
  channel: 'in_app',
  entity_type: 'case',
  entity_id: 'case-1',
  read_at: null,
};

/** Minimal fluent stand-in for a Knex QueryBuilder, resolved via `then`/`first`/`returning`. */
function queryBuilder(result: unknown) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const builder: any = {};
  const chainMethods = ['where', 'andWhere', 'whereNull', 'whereNotNull', 'orderBy', 'limit', 'offset', 'select'];
  chainMethods.forEach((method) => {
    builder[method] = jest.fn(() => builder);
  });
  builder.count = jest.fn(() => builder);
  builder.insert = jest.fn(() => builder);
  builder.update = jest.fn(() => builder);
  builder.first = jest.fn(() => Promise.resolve(Array.isArray(result) ? result[0] : result));
  builder.returning = jest.fn(() => Promise.resolve(result));
  builder.clone = jest.fn(() => builder);
  builder.then = (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return builder;
}

const mockDb = db as unknown as jest.Mock;

function mockTables(map: Record<string, () => unknown>) {
  mockDb.mockImplementation((table: string) => {
    const builder = map[table];
    if (!builder) throw new Error(`Unexpected table in test: ${table}`);
    return builder();
  });
}

afterEach(() => {
  jest.clearAllMocks();
  mockDb.mockReset();
});

describe('createNotification', () => {
  it('inserts a notification row with channel=in_app and emails the recipient', async () => {
    const notificationsBuilder = queryBuilder(undefined);
    notificationsBuilder.returning = jest.fn(() => Promise.resolve([BASE_NOTIFICATION]));
    mockTables({
      notifications: () => notificationsBuilder,
      users: () => queryBuilder({ email: 'alex@acmefleet.test', first_name: 'Alex', last_name: 'Kim' }),
    });

    await notificationService.createNotification(db, {
      organizationId: ORG_ID,
      userId: USER_ID,
      title: 'New case assigned: MAINT-2026-000001',
      body: 'Drone #1 - Repair (Priority: high)',
      type: 'case_assigned',
      entityType: 'case',
      entityId: 'case-1',
      priority: 'high',
    });

    expect(notificationsBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({ channel: 'in_app', type: 'case_assigned', entity_type: 'case', entity_id: 'case-1' })
    );
    expect(mockSendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'alex@acmefleet.test',
        subject: expect.stringContaining('MAINT-2026-000001'),
        html: expect.stringContaining('Alex Kim'),
      })
    );
  });

  it('does not email for in-app-only types such as system notices', async () => {
    const notificationsBuilder = queryBuilder(undefined);
    notificationsBuilder.returning = jest.fn(() => Promise.resolve([BASE_NOTIFICATION]));
    mockTables({
      notifications: () => notificationsBuilder,
      users: () => queryBuilder({ email: 'alex@acmefleet.test', first_name: 'Alex', last_name: 'Kim' }),
    });

    await notificationService.createNotification(db, {
      organizationId: ORG_ID,
      userId: USER_ID,
      title: 'System notice',
      type: 'system',
    });

    expect(notificationsBuilder.insert).toHaveBeenCalled();
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it('skips the email when the target user has no email on record', async () => {
    const notificationsBuilder = queryBuilder(undefined);
    notificationsBuilder.returning = jest.fn(() => Promise.resolve([BASE_NOTIFICATION]));
    mockTables({ notifications: () => notificationsBuilder, users: () => queryBuilder(undefined) });

    await notificationService.createNotification(db, {
      organizationId: ORG_ID,
      userId: USER_ID,
      title: 'New case assigned: MAINT-2026-000001',
      type: 'case_assigned',
      entityType: 'case',
      entityId: 'case-1',
    });

    expect(mockSendEmail).not.toHaveBeenCalled();
  });
});

describe('getNotifications', () => {
  it('scopes to the requesting user and org, and returns unread_count', async () => {
    const listBuilder = queryBuilder([BASE_NOTIFICATION]);
    listBuilder.count = jest.fn(() => queryBuilder({ count: '1' }));
    const unreadBuilder = queryBuilder({ count: '3' });
    mockDb.mockImplementationOnce(() => listBuilder).mockImplementationOnce(() => unreadBuilder);

    const result = await notificationService.getNotifications(ORG_ID, USER_ID, {});

    expect(listBuilder.where).toHaveBeenCalledWith({ organization_id: ORG_ID, user_id: USER_ID });
    expect(result.unread_count).toBe(3);
    expect(result.data).toEqual([BASE_NOTIFICATION]);
  });

  it('applies a read=false filter as whereNull(read_at)', async () => {
    const listBuilder = queryBuilder([]);
    listBuilder.count = jest.fn(() => queryBuilder({ count: '0' }));
    const unreadBuilder = queryBuilder({ count: '0' });
    mockDb.mockImplementationOnce(() => listBuilder).mockImplementationOnce(() => unreadBuilder);

    await notificationService.getNotifications(ORG_ID, USER_ID, { read: false });

    expect(listBuilder.whereNull).toHaveBeenCalledWith('read_at');
  });

  it('applies a read=true filter as whereNotNull(read_at)', async () => {
    const listBuilder = queryBuilder([]);
    listBuilder.count = jest.fn(() => queryBuilder({ count: '0' }));
    const unreadBuilder = queryBuilder({ count: '0' });
    mockDb.mockImplementationOnce(() => listBuilder).mockImplementationOnce(() => unreadBuilder);

    await notificationService.getNotifications(ORG_ID, USER_ID, { read: true });

    expect(listBuilder.whereNotNull).toHaveBeenCalledWith('read_at');
  });
});

describe('markNotificationRead', () => {
  it('marks a notification belonging to the requesting user as read', async () => {
    const notificationsBuilder = queryBuilder(BASE_NOTIFICATION);
    notificationsBuilder.returning = jest.fn(() => Promise.resolve([{ ...BASE_NOTIFICATION, read_at: new Date() }]));
    mockTables({ notifications: () => notificationsBuilder });

    const result = await notificationService.markNotificationRead(ORG_ID, USER_ID, NOTIFICATION_ID);

    expect(notificationsBuilder.where).toHaveBeenCalledWith({ organization_id: ORG_ID, user_id: USER_ID, id: NOTIFICATION_ID });
    expect(result.read_at).toBeDefined();
  });

  it('throws 404 when the notification does not belong to the requesting user', async () => {
    mockTables({ notifications: () => queryBuilder(undefined) });

    await expect(notificationService.markNotificationRead(ORG_ID, USER_ID, 'someone-elses-notif')).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});

describe('markAllNotificationsRead', () => {
  it('returns the number of notifications updated', async () => {
    mockTables({ notifications: () => queryBuilder(4) });

    const updated = await notificationService.markAllNotificationsRead(ORG_ID, USER_ID);

    expect(updated).toBe(4);
  });
});
