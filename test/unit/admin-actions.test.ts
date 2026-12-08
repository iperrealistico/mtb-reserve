import { describe, it, expect, vi, beforeEach } from 'vitest';
import { deleteBikeTypeAction, updateBikeTypeAction } from '@/app/[slug]/admin/(protected)/inventory/actions';
import { db } from '@/lib/db';
import { ensureTenantAuthenticated } from '@/lib/auth';

vi.mock('@/lib/db', () => ({
    db: {
        bikeType: {
            update: vi.fn(),
            delete: vi.fn(),
        },
    },
}));

vi.mock('@/lib/auth', () => ({
    ensureTenantAuthenticated: vi.fn(),
}));

vi.mock('next/cache', () => ({
    revalidatePath: vi.fn(),
}));

describe('Inventory actions', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('requires an authenticated session to update inventory', async () => {
        vi.mocked(ensureTenantAuthenticated).mockRejectedValueOnce(new Error('Unauthorized'));

        const formData = new FormData();
        formData.append('id', 'bike-1');
        formData.append('slug', 'test-tenant');
        formData.append('totalStock', '5');
        formData.append('brokenCount', '0');

        await expect(updateBikeTypeAction(formData)).rejects.toThrow('Unauthorized');

        expect(db.bikeType.update).not.toHaveBeenCalled();
    });

    it('uses the authorized internal tenant in update and delete queries', async () => {
        vi.mocked(ensureTenantAuthenticated).mockResolvedValue({
            tenantSlug: 'test-tenant',
            session: {} as never,
        });
        const formData = new FormData();
        formData.append('id', 'bike-1');
        formData.append('slug', 'public-test-tenant');
        formData.append('totalStock', '5');
        formData.append('brokenCount', '0');

        await updateBikeTypeAction(formData);
        await deleteBikeTypeAction(formData);

        const where = { id: 'bike-1', tenantSlug: 'test-tenant' };
        expect(db.bikeType.update).toHaveBeenCalledWith(expect.objectContaining({ where }));
        expect(db.bikeType.delete).toHaveBeenCalledWith({ where });
    });
});
