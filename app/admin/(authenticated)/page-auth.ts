import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { ensureSuperAdmin, isAuthenticationError } from "@/lib/auth";

export const requireSuperAdminPage = cache(async () => {
    try {
        await ensureSuperAdmin();
    } catch (error) {
        if (isAuthenticationError(error)) redirect("/admin/login");
        throw error;
    }
});
