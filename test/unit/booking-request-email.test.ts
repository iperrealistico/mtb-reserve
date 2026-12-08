import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAvailabilityAction, submitBookingAction } from '@/app/[slug]/actions';
import { db } from '@/lib/db';
import { sendConfirmationLink } from '@/lib/email';
import { getComputedSlots, getPublishedTenantBySlug, getTenantRouteSlug } from '@/lib/tenants';
import { createZonedDate } from '@/lib/time';

vi.mock('@/lib/db', () => ({
    db: {
        bikeType: {
            findUnique: vi.fn(),
        },
        bookingItem: {
            aggregate: vi.fn(),
        },
        booking: {
            create: vi.fn(),
            delete: vi.fn(),
        },
        $transaction: vi.fn(),
    },
}));

vi.mock('@/lib/tenants', () => ({
    getPublishedTenantBySlug: vi.fn(),
    getTenantSettings: vi.fn(),
    getComputedSlots: vi.fn(),
    getTenantRouteSlug: vi.fn(),
}));

vi.mock('@/lib/time', () => ({
    createZonedDate: vi.fn(),
}));

vi.mock('@/lib/email', () => ({
    sendConfirmationLink: vi.fn(),
}));

vi.mock('@/lib/rate-limit', () => ({
    rateLimit: vi.fn().mockResolvedValue({ success: true, limit: 10, remaining: 9, reset: new Date() }),
}));

function createBookingForm() {
    const formData = new FormData();
    formData.append('slug', 'trail-hub');
    formData.append('date', '2026-05-01');
    formData.append('slotId', 'morning');
    formData.append('bikeTypeId', 'bike-1');
    formData.append('quantity', '2');
    formData.append('customerName', 'Alice Rider');
    formData.append('customerEmail', 'alice@example.com');
    formData.append('customerPhone', '+39 333 0000000');
    return formData;
}

describe('public booking actions', () => {
    beforeEach(() => {
        vi.clearAllMocks();

        vi.mocked(getPublishedTenantBySlug).mockResolvedValue({ slug: 'trail-hub', timezone: 'Europe/Rome' } as never);
        vi.mocked(getComputedSlots).mockReturnValue([{ id: 'morning', start: '09:00', end: '11:00' }] as never);
        vi.mocked(getTenantRouteSlug).mockReturnValue('trail-hub');

        const start = new Date('2026-05-01T09:00:00.000Z');
        const end = new Date('2026-05-01T11:00:00.000Z');
        vi.mocked(createZonedDate).mockImplementation((_, time) => time === '09:00' ? start : end);

        vi.mocked(db.bikeType.findUnique).mockResolvedValue({
            id: 'bike-1',
            name: 'E-Bike',
            totalStock: 5,
            brokenCount: 0,
            costPerHour: 20,
        } as never);
        vi.mocked(db.bookingItem.aggregate).mockResolvedValue({ _sum: { quantity: 0 } } as never);
        vi.mocked(db.booking.create).mockResolvedValue({
            id: 'booking-1',
            confirmationToken: 'token-123',
        } as never);
        vi.mocked(db.$transaction).mockImplementation(async (callback: (tx: typeof db) => unknown) => callback(db) as never);
    });

    it('rolls back the pending booking if the confirmation email cannot be sent', async () => {
        vi.mocked(sendConfirmationLink).mockResolvedValue({ error: new Error('Resend down') });

        const result = await submitBookingAction({}, createBookingForm());

        expect(result).toEqual({
            error: 'We could not send the confirmation email. Please try again.',
        });
        expect(db.booking.delete).toHaveBeenCalledWith({ where: { id: 'booking-1' } });
    });

    it('scopes bike selections to the booking tenant before creating a booking', async () => {
        vi.mocked(db.bikeType.findUnique).mockResolvedValueOnce(null);

        const result = await submitBookingAction({}, createBookingForm());

        expect(db.bikeType.findUnique).toHaveBeenCalledWith({
            where: { id: 'bike-1', tenantSlug: 'trail-hub' },
        });
        expect(result).toEqual({ error: 'Invalid bike type.' });
        expect(db.booking.create).not.toHaveBeenCalled();
        expect(sendConfirmationLink).not.toHaveBeenCalled();
    });

    it('requires a published tenant for availability and booking requests', async () => {
        vi.mocked(getPublishedTenantBySlug).mockResolvedValue(null);

        await expect(getAvailabilityAction('trail-hub', new Date())).resolves.toEqual({
            slots: [],
            availability: {},
        });
        await expect(submitBookingAction({}, createBookingForm())).resolves.toEqual({
            error: 'Tenant not found',
        });
        expect(db.$transaction).not.toHaveBeenCalled();
    });
});
