import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { ensureTenantAuthenticated, isAuthenticationError } from "@/lib/auth";

export const getAuthorizedTenantSlug = cache(async (slug: string) => {
    try {
        const { tenantSlug } = await ensureTenantAuthenticated(slug);
        return tenantSlug;
    } catch (error) {
        if (isAuthenticationError(error)) redirect(`/${encodeURIComponent(slug)}/admin/login`);
        throw error;
    }
});
