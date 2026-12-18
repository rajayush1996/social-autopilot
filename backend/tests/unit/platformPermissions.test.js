import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../../src/config/db.js';
import FeatureConfigService from '../../src/services/featureConfigService.js';
import AuthService from '../../src/services/authService.js';

describe('Platform Permissions & Super Admin Controls Unit Tests', () => {
  let restoreStubs = () => {};

  before(async () => {
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch {
      const settings = new Map();
      const origSystemSetting = {
        findUnique: prisma.systemSetting.findUnique,
        create: prisma.systemSetting.create,
        upsert: prisma.systemSetting.upsert,
      };
      const origUser = {
        findUnique: prisma.user.findUnique,
        findFirst: prisma.user.findFirst,
      };

      prisma.systemSetting.findUnique = async ({ where }) => settings.get(where.key) ?? null;
      prisma.systemSetting.create = async ({ data }) => {
        const record = { key: data.key, value: data.value };
        settings.set(record.key, record);
        return record;
      };
      prisma.systemSetting.upsert = async ({ where, update, create }) => {
        const existing = settings.get(where.key);
        const record = existing
          ? { ...existing, value: update.value }
          : { key: create.key, value: create.value };
        settings.set(record.key, record);
        return record;
      };
      prisma.user.findUnique = async ({ where }) => ({
        id: where.id,
        role: 'USER',
        plan: 'FREE',
      });
      prisma.user.findFirst = async () => null;

      restoreStubs = () => {
        Object.assign(prisma.systemSetting, origSystemSetting);
        Object.assign(prisma.user, origUser);
      };
    }
  });

  after(() => {
    restoreStubs();
  });

  it('should retrieve default Platform Status Matrix with ENABLED, COMING_SOON, and DISABLED states', async () => {
    const matrix = await FeatureConfigService.getPlatformStatusMatrix();
    assert.ok(matrix, 'Platform status matrix should exist');
    assert.equal(matrix.LINKEDIN, 'ENABLED');
    assert.equal(typeof matrix.INSTAGRAM, 'string');
    assert.equal(typeof matrix.FACEBOOK, 'string');
  });

  it('should retrieve Plan Features Matrix with default tier configs', async () => {
    const planMatrix = await FeatureConfigService.getPlanFeaturesMatrix();
    assert.ok(planMatrix.FREE, 'FREE plan should exist in matrix');
    assert.ok(planMatrix.PRO, 'PRO plan should exist in matrix');
    assert.ok(planMatrix.ENTERPRISE, 'ENTERPRISE plan should exist in matrix');
    assert.ok(Array.isArray(planMatrix.FREE.allowedPlatforms), 'FREE plan should have allowedPlatforms array');
  });

  it('should reject getOAuthUrl when platform is unsupported or disabled', async () => {
    await assert.rejects(
      async () => {
        await AuthService.getOAuthUrl({ platform: 'UNSUPPORTED_XYZ', userIdInput: 'test-user-id' });
      },
      (err) => {
        assert.ok(err.message.includes('Unsupported platform') || err.message.includes('disabled'));
        return true;
      }
    );
  });
});
