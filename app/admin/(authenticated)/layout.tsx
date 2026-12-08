import SuperAdminNav from "./nav";
import { requireSuperAdminPage } from "./page-auth";

export default async function SuperAdminAuthenticatedLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    await requireSuperAdminPage();

    return (
        <div className="min-h-screen bg-gray-50">
            <SuperAdminNav />
            <main className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
                {children}
            </main>
        </div>
    );
}
