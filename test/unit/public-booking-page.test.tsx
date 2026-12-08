import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import BookingPage from "@/app/[slug]/page";
import BookingWizard from "@/components/booking/booking-wizard";

const { findTenant } = vi.hoisted(() => ({ findTenant: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: { tenant: { findFirst: findTenant } } }));
vi.mock("@/components/booking/booking-wizard", () => ({ default: vi.fn(() => null) }));

describe("public booking page", () => {
    it("selects public inventory fields and keeps the organizer record server-side", async () => {
        const bikeTypes = [{ id: "bike-1", name: "Trail Bike", description: "Full suspension", costPerHour: 10 }];
        const tenant = {
            slug: "internal-shop",
            publicSlug: "trail-shop",
            name: "Trail Shop",
            contactEmail: "booking@example.com",
            contactPhone: null,
            timezone: "Europe/Rome",
            settings: { content: { infoBox: "Collect your bike from the shop." } },
            bikeTypes,
        };
        findTenant.mockResolvedValue(tenant);

        render(await BookingPage({ params: Promise.resolve({ slug: "trail-shop" }) }));

        expect(findTenant).toHaveBeenCalledWith({
            where: {
                isPublished: true,
                OR: [
                    { publicSlug: "trail-shop" },
                    { AND: [{ publicSlug: null }, { slug: "trail-shop" }] },
                ],
            },
            select: {
                slug: true,
                publicSlug: true,
                name: true,
                contactEmail: true,
                contactPhone: true,
                timezone: true,
                settings: true,
                bikeTypes: { select: { id: true, name: true, description: true, costPerHour: true } },
            },
        });
        expect(vi.mocked(BookingWizard).mock.calls[0]?.[0]).toEqual({ bikeTypes, routeSlug: "trail-shop" });
        expect(screen.getByText("Trail Shop")).toBeTruthy();
        expect(screen.getByText("Collect your bike from the shop.")).toBeTruthy();
    });
});
