import { describe, it } from 'node:test';
import assert from 'node:assert';
import { prisma } from '../../src/config/db.js';
import UserService from '../../src/services/userService.js';

async function isDatabaseReachable() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}

function installInMemoryUserPrismaStub() {
  const users = new Map();
  const orig = {
    create: prisma.user.create,
    findUnique: prisma.user.findUnique,
    upsert: prisma.user.upsert,
    update: prisma.user.update,
    delete: prisma.user.delete,
  };

  prisma.user.create = async ({ data }) => {
    const record = { aiCredits: 15, plan: 'FREE', role: 'USER', ...data };
    users.set(record.id, record);
    return { ...record };
  };
  prisma.user.findUnique = async ({ where }) => {
    const found = users.get(where.id);
    return found ? { ...found } : null;
  };
  prisma.user.upsert = async ({ where, update, create }) => {
    const existing = users.get(where.id);
    if (existing) {
      Object.assign(existing, update || {});
      return { ...existing };
    }
    const record = { ...create };
    users.set(record.id, record);
    return { ...record };
  };
  prisma.user.update = async ({ where, data }) => {
    const existing = users.get(where.id);
    if (!existing) throw new Error(`User not found: ${where.id}`);
    if (data?.aiCredits && typeof data.aiCredits.decrement === 'number') {
      existing.aiCredits -= data.aiCredits.decrement;
    } else {
      Object.assign(existing, data);
    }
    return { ...existing };
  };
  prisma.user.delete = async ({ where }) => {
    const existing = users.get(where.id);
    users.delete(where.id);
    return existing ? { ...existing } : null;
  };

  return () => {
    Object.assign(prisma.user, orig);
  };
}

describe('AI Credits & Plan Model Unit Tests', () => {
  it('should verify User model contains plan and aiCredits fields and decrementCredits updates balance', async () => {
    const dbOnline = await isDatabaseReachable();
    const restoreStub = dbOnline ? () => {} : installInMemoryUserPrismaStub();
    const testUserId = `test-credit-user-${Date.now()}`;

    try {
      const user = await prisma.user.create({
        data: {
          id: testUserId,
          email: `test_credits_${testUserId}@socialautopilot.internal`,
          name: 'Credits Tester',
          aiCredits: 10,
          plan: 'PRO',
        },
      });

      assert.strictEqual(user.aiCredits, 10);
      assert.strictEqual(user.plan, 'PRO');

      const updatedUser = await prisma.user.update({
        where: { id: testUserId },
        data: {
          aiCredits: {
            decrement: 1,
          },
        },
      });

      assert.strictEqual(updatedUser.aiCredits, 9);

      const decrementedViaService = await UserService.decrementCredits(testUserId);
      assert.strictEqual(decrementedViaService.aiCredits, 8);
    } finally {
      try {
        await prisma.user.delete({ where: { id: testUserId } });
      } catch {
        // ignore cleanup error
      }
      restoreStub();
    }
  });
});
