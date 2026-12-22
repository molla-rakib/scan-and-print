"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  GiftIcon,
  LayoutDashboardIcon,
  ListOrderedIcon,
  PrinterIcon,
  QrCodeIcon,
  SettingsIcon,
  ShieldIcon,
  WalletIcon,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { formatNumber } from "@/lib/constants";
import { cn } from "@/lib/utils";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { useCloseOnMobile } from "../hooks/use-close-on-mobile";

const nav = [
  {
    href: "/dashboard",
    label: "সারসংক্ষেপ",
    icon: LayoutDashboardIcon,
    color: "text-blue-600",
  },
  {
    href: "/dashboard/jobs",
    label: "প্রিন্ট অর্ডার",
    icon: ListOrderedIcon,
    color: "text-violet-600",
  },
  {
    href: "/dashboard/devices",
    label: "ডিভাইস",
    icon: PrinterIcon,
    color: "text-emerald-600",
  },
  {
    href: "/dashboard/qr",
    label: "QR ও লিংক",
    icon: QrCodeIcon,
    color: "text-amber-600",
  },
  {
    href: "/dashboard/billing",
    label: "বিল ও পেমেন্ট",
    icon: WalletIcon,
    color: "text-emerald-600",
  },
  {
    href: "/dashboard/referral",
    label: "রেফার করুন",
    icon: GiftIcon,
    color: "text-rose-600",
  },
  {
    href: "/dashboard/settings",
    label: "সেটিংস",
    icon: SettingsIcon,
    color: "text-sky-600",
  },
];

// Active item: solid royal blue with white text and icon.
const activeClass =
  "data-active:bg-sidebar-primary data-active:text-sidebar-primary-foreground data-active:hover:bg-sidebar-primary/90 data-active:hover:text-sidebar-primary-foreground data-active:[&>svg]:text-sidebar-primary-foreground";

/**
 * The sidebar shell renders outside any Suspense boundary so it hydrates together with
 * SidebarProvider (which decides desktop vs mobile). User-specific parts stream into the slots.
 */
export function AppSidebar({
  extraItems,
  footer,
}: {
  extraItems?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const pathname = usePathname();
  const closeOnMobile = useCloseOnMobile();

  return (
    <Sidebar>
      <SidebarHeader className="px-5 py-5">
        <Logo className="h-7" />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {nav.map((item) => (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    isActive={
                      item.href === "/dashboard"
                        ? pathname === item.href
                        : pathname.startsWith(item.href)
                    }
                    className={activeClass}
                    render={<Link href={item.href} onClick={closeOnMobile} />}
                  >
                    <item.icon className={item.color} />
                    <span>{item.label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
              {extraItems}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>{footer}</SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

/**
 * The admin panel link, set apart from the shop pages: a divider above, a rose tint with an icon tile, and
 * the number of manual payments waiting for approval. Solid rose (not blue) while an admin page is open.
 */
export function AdminNavItem({ pending = 0 }: { pending?: number }) {
  const pathname = usePathname();
  const closeOnMobile = useCloseOnMobile();
  return (
    <SidebarMenuItem className="mt-3 border-t border-sidebar-border pt-3">
      <SidebarMenuButton
        isActive={pathname.startsWith("/dashboard/admin")}
        className={cn(
          // Not on an admin page: light rose, a shade darker on hover.
          "h-11 border border-rose-200 bg-gradient-to-r from-rose-50 to-pink-50 font-semibold text-rose-900 shadow-sm hover:from-rose-100 hover:to-pink-100 hover:text-rose-950 active:text-rose-950 dark:border-rose-900 dark:from-rose-950/60 dark:to-pink-950/60 dark:text-rose-100 dark:hover:text-rose-50 dark:active:text-rose-50",
          // On an admin page: solid rose with white text, also while hovered or pressed. data-active: compiles to
          // a zero-specificity :where(), so the plain hover: tint above would win; the data-active:hover: pair
          // matches its specificity and comes later in the CSS.
          "data-active:border-transparent data-active:from-rose-600 data-active:to-pink-600 data-active:text-white data-active:shadow-md data-active:shadow-rose-500/25 data-active:hover:from-rose-700 data-active:hover:to-pink-700 data-active:hover:text-white data-active:active:text-white"
        )}
        render={<Link href="/dashboard/admin" onClick={closeOnMobile} />}
      >
        <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-sm in-data-active:bg-white/20 in-data-active:from-transparent in-data-active:to-transparent">
          <ShieldIcon className="size-4" />
        </span>
        <span>অ্যাডমিন প্যানেল</span>
        {pending > 0 && (
          <span
            className="ml-auto rounded-full bg-amber-500 px-1.5 text-xs font-semibold text-white tabular-nums"
            aria-label={`${formatNumber(pending)}টি পেমেন্ট যাচাইয়ের অপেক্ষায়`}
          >
            {formatNumber(pending)}
          </span>
        )}
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
