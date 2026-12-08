import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import AdminNav from "./nav";
import { getAuthorizedTenantSlug } from "./authorization";

export default async function AdminProtectedLayout({
    children,
    params,
}: {
    children: React.ReactNode;
    params: Promise<{ slug: string }>;
}) {
    const { slug } = await params;
    const tenantSlug = await getAuthorizedTenantSlug(slug);
    const tenant = await db.tenant.findUnique({ where: { slug: tenantSlug }, select: { name: true } });

    if (!tenant) notFound();

    return (
        <div className="min-h-screen bg-gray-50">
            <AdminNav slug={slug} accountLabel={tenant.name} />
            <main className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
                {children}
            </main>
        </div>
    );
}
