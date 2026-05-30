import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../src/entity/orm', () => ({
	default: vi.fn(),
}));
vi.mock('../../src/service/email-service', () => ({
	default: { selectById: vi.fn() },
}));
vi.mock('../../src/service/att-service', () => ({
	default: { selectByEmailIds: vi.fn() },
}));
vi.mock('../../src/i18n/i18n', () => ({
	t: (key) => key,
}));

import starService from '../../src/service/star-service';
import emailService from '../../src/service/email-service';
import orm from '../../src/entity/orm';
import BizError from '../../src/error/biz-error';

function mockOrmChain() {
	const chain = {
		select: vi.fn().mockReturnThis(),
		from: vi.fn().mockReturnThis(),
		where: vi.fn().mockReturnThis(),
		get: vi.fn().mockResolvedValue(null),
		insert: vi.fn().mockReturnThis(),
		values: vi.fn().mockReturnThis(),
		run: vi.fn().mockResolvedValue(undefined),
	};
	orm.mockReturnValue(chain);
	return chain;
}

describe('starService.add – user ownership check regression', () => {
	const ctx = {};

	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('should throw BizError when a different user tries to star another user\'s email', async () => {
		const ownerUserId = 1;
		const attackerUserId = 2;
		const emailId = 100;

		emailService.selectById.mockResolvedValue({ userId: ownerUserId });
		mockOrmChain();

		await expect(
			starService.add(ctx, { emailId }, attackerUserId)
		).rejects.toThrow(BizError);
	});

	it('should NOT throw when the email owner stars their own email', async () => {
		const ownerUserId = 1;
		const emailId = 100;

		emailService.selectById.mockResolvedValue({ userId: ownerUserId });
		const chain = mockOrmChain();

		await expect(
			starService.add(ctx, { emailId }, ownerUserId)
		).resolves.toBeUndefined();

		expect(chain.insert).toHaveBeenCalled();
	});

	it('should throw BizError when the email does not exist', async () => {
		emailService.selectById.mockResolvedValue(null);
		mockOrmChain();

		await expect(
			starService.add(ctx, { emailId: 999 }, 1)
		).rejects.toThrow(BizError);
	});

	it('reproduces the original bug: !email.userId === userId was always false for truthy userIds', () => {
		const email = { userId: 1 };
		const attackerUserId = 2;

		// The original buggy expression: !email.userId === userId
		// !1 evaluates to false, then false === 2 is false
		// So the check never caught a non-owner – the guard was dead code.
		const buggyResult = !email.userId === attackerUserId;
		expect(buggyResult).toBe(false);

		// The fixed expression: email.userId !== userId
		const fixedResult = email.userId !== attackerUserId;
		expect(fixedResult).toBe(true);
	});
});
