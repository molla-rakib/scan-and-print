import { countPendingManualPayments } from "@/features/admin/queries"
import { getUserAndShop } from "@/lib/auth"
import { AdminNavItem } from "./app-sidebar"
import { UserMenu } from "./user-menu"

// Sidebar slots must not redirect: an admin without a shop can still open the admin panel.
export async function SidebarAdminItem() {
  const { user } = await getUserAndShop()
  if (!user.isAdmin) return null
  return <AdminNavItem pending={await countPendingManualPayments()} />
}

export async function SidebarUser() {
  const { user, shop } = await getUserAndShop()
  return <UserMenu title={shop?.name ?? (user.name || user.email)} email={user.email} isAdmin={user.isAdmin} />
}
