import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ensureSuperAdmin, ensureTenantAuthenticated, getSession, isAuthenticationError } from "@/lib/auth";

const mocks = vi.hoisted(() => ({
    readSession: vi.fn(),
    resolveTenant: vi.fn(),
    findTenant: vi.fn(),
    findAdmin: vi.fn(),
}));

vi.mock("iron-session", () => ({ getIronSession: mocks.readSession }));
vi.mock("@/lib/tenants", () => ({ getTenantInternalSlug: mocks.resolveTenant }));
vi.mock("@/lib/db", () => ({
    db: {
        tenant: { findUnique: mocks.findTenant },
        superAdmin: { findUnique: mocks.findAdmin },
    },
}));

describe("session authorization", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        vi.stubEnv("SESSION_SECRET", "session-secret-for-unit-test-only-0000");
    });

    afterEach(() => vi.unstubAllEnvs());

    it("requires a configured session secret before reading a cookie", async () => {
        vi.stubEnv("SESSION_SECRET", undefined);

        await expect(getSession()).rejects.toThrow("SESSION_SECRET");
        expect(mocks.readSession).not.toHaveBeenCalled();
    });

    it("returns the authorized internal organization identifier for a public slug", async () => {
        const session = { isLoggedIn: true, tenantSlug: "internal-shop", tokenVersion: 3 };
        mocks.readSession.mockResolvedValue(session);
        mocks.resolveTenant.mockResolvedValue("internal-shop");
        mocks.findTenant.mockResolvedValue({ tokenVersion: 3 });

        await expect(ensureTenantAuthenticated("public-shop")).resolves.toEqual({
            session,
            tenantSlug: "internal-shop",
        });
        expect(mocks.findTenant).toHaveBeenCalledWith({
            where: { slug: "internal-shop" },
            select: { tokenVersion: true },
        });
    });

    it("rejects a revoked super admin session without writing cookies", async () => {
        const destroy = vi.fn();
        mocks.readSession.mockResolvedValue({ isLoggedIn: true, isSuperAdmin: true, superAdminId: "admin", tokenVersion: 1, destroy });
        mocks.findAdmin.mockResolvedValue({ tokenVersion: 2 });

        await expect(ensureSuperAdmin()).rejects.toSatisfy(isAuthenticationError);
        expect(destroy).not.toHaveBeenCalled();
    });
});
