"use server";

import { db } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { ensureTenantAuthenticated } from "@/lib/auth";

export async function createBikeTypeAction(formData: FormData) {
    const slug = formData.get("slug") as string;
    const { tenantSlug } = await ensureTenantAuthenticated(slug);

    const name = formData.get("name") as string;
    const totalStock = Number(formData.get("totalStock"));

    if (!name) return { error: "Missing fields" };

    await db.bikeType.create({
        data: {
            tenantSlug,
            name,
            totalStock,
            brokenCount: 0,
            description: formData.get("description") as string,
            costPerHour: Number(formData.get("costPerHour")) || 0
        }
    });

    revalidatePath(`/${slug}/admin/inventory`);
}

export async function updateBikeTypeAction(formData: FormData) {
    const slug = formData.get("slug") as string;
    const { tenantSlug } = await ensureTenantAuthenticated(slug);

    const id = formData.get("id") as string;
    const totalStock = Number(formData.get("totalStock"));
    const brokenCount = Number(formData.get("brokenCount"));

    await db.bikeType.update({
        where: { id, tenantSlug },
        data: {
            totalStock,
            brokenCount,
            description: formData.get("description") as string,
            costPerHour: Number(formData.get("costPerHour")) || 0
        }
    });

    revalidatePath(`/${slug}/admin/inventory`);
    revalidatePath(`/${slug}`); // Update availability on public page
}
export async function deleteBikeTypeAction(formData: FormData) {
    const slug = formData.get("slug") as string;
    const { tenantSlug } = await ensureTenantAuthenticated(slug);

    const id = formData.get("id") as string;
    if (!id) return { error: "Missing ID" };

    await db.bikeType.delete({
        where: { id, tenantSlug }
    });

    revalidatePath(`/${slug}/admin/inventory`);
    revalidatePath(`/${slug}`);
}
