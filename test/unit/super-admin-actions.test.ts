import { getIronSession } from "iron-session";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteTenantAction, sendTenantEmailAction } from "@/app/admin/(authenticated)/actions";
import { saveEmailTemplateAction } from "@/app/admin/(authenticated)/emails/actions";
import type { SessionData } from "@/lib/auth";

const operations = vi.hoisted(() => ({
    findSuperAdmin: vi.fn(),
    deleteTenant: vi.fn(),
    sendEmail: vi.fn(),
    saveTemplate: vi.fn(),
}));

vi.mock("iron-session", () => ({ getIronSession: vi.fn() }));
vi.mock("@/lib/db", () => ({
    db: {
        superAdmin: { findUnique: operations.findSuperAdmin },
        tenant: { delete: operations.deleteTenant },
        emailTemplate: { upsert: operations.saveTemplate },
    },
}));
vi.mock("@/lib/email", () => ({ sendEmail: operations.sendEmail }));
vi.mock("@/lib/signup", () => ({ resendOrganizerAccess: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

function setSession(session: SessionData) {
    vi.mocked(getIronSession).mockResolvedValue({
        ...session,
        destroy: vi.fn(),
        save: vi.fn(),
        updateConfig: vi.fn(),
    });
}

describe("Super admin action authorization", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.stubEnv("SESSION_SECRET", "session-secret-for-unit-test-only-0000");
        operations.findSuperAdmin.mockResolvedValue({ tokenVersion: 2 });
    });

    afterEach(() => vi.unstubAllEnvs());

    it.each([
        { role: "guest", session: { isLoggedIn: false }, error: "Unauthorized" },
        { role: "organizer", session: { isLoggedIn: true, tenantSlug: "example", tokenVersion: 2 }, error: "Unauthorized" },
        { role: "revoked administrator", session: { isLoggedIn: true, isSuperAdmin: true, superAdminId: "administrator", tokenVersion: 1 }, error: "Session invalid" },
    ])("denies privileged operations for a $role", async ({ session, error }) => {
        setSession(session);

        const formData = new FormData();
        formData.set("slug", "example");
        formData.set("to", "organizer@example.com");
        formData.set("subject", "Example subject");
        formData.set("body", "Example message");

        await expect(deleteTenantAction(null, formData)).rejects.toThrow(error);
        await expect(sendTenantEmailAction(null, formData)).rejects.toThrow(error);
        await expect(saveEmailTemplateAction("confirmation", "Confirmation", "Example template")).rejects.toThrow(error);

        expect(operations.deleteTenant).not.toHaveBeenCalled();
        expect(operations.sendEmail).not.toHaveBeenCalled();
        expect(operations.saveTemplate).not.toHaveBeenCalled();
    });

    it("lets a verified super administrator save an email template", async () => {
        setSession({ isLoggedIn: true, isSuperAdmin: true, superAdminId: "administrator", tokenVersion: 2 });

        await expect(saveEmailTemplateAction("confirmation", "Confirmation", "Example template")).resolves.toEqual({ success: true });

        expect(operations.saveTemplate).toHaveBeenCalledOnce();
    });
});
