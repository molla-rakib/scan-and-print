"use client";

import Link from "next/link";
import {
  ChevronsUpDownIcon,
  LogOutIcon,
  MonitorSmartphoneIcon,
  SettingsIcon,
  ShieldIcon,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenuButton } from "@/components/ui/sidebar";
import { useUserMenu } from "../hooks/use-user-menu";

/** Account menu in the sidebar footer: shop name and email, settings, admin, logout and logout everywhere. */
export function UserMenu({
  title,
  email,
  isAdmin,
}: {
  title: string;
  email: string;
  isAdmin: boolean;
}) {
  const {
    closeOnMobile,
    logOut,
    confirmEverywhere,
    setConfirmEverywhere,
    logOutEverywhere,
  } = useUserMenu();
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<SidebarMenuButton size="lg" />}>
          <Avatar className="size-8 rounded-lg">
            <AvatarFallback className="rounded-lg bg-primary text-primary-foreground">
              {title.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="grid flex-1 text-left text-sm leading-tight">
            <span className="truncate font-medium">{title}</span>
            <span className="truncate text-xs text-muted-foreground">
              {email}
            </span>
          </div>
          <ChevronsUpDownIcon className="ml-auto size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side="top"
          align="start"
          className="w-(--anchor-width) min-w-56"
        >
          {/* Base UI requires GroupLabel to sit inside a Group; without it the menu throws on open. */}
          <DropdownMenuGroup>
            <DropdownMenuLabel className="truncate">{email}</DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            render={<Link href="/dashboard/settings" onClick={closeOnMobile} />}
          >
            <SettingsIcon /> সেটিংস
          </DropdownMenuItem>
          {isAdmin && (
            <DropdownMenuItem
              render={<Link href="/dashboard/admin" onClick={closeOnMobile} />}
            >
              <ShieldIcon /> অ্যাডমিন
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setConfirmEverywhere(true)}>
            <MonitorSmartphoneIcon /> সব ডিভাইস থেকে লগআউট
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onClick={logOut}>
            <LogOutIcon /> লগআউট
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={confirmEverywhere} onOpenChange={setConfirmEverywhere}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>সব ডিভাইস থেকে লগআউট করবেন?</DialogTitle>
            <DialogDescription>
              এই অ্যাকাউন্ট যত ফোন ও কম্পিউটারে খোলা আছে, সবখান থেকে লগআউট হবে,
              দোকানের কম্পিউটার থেকেও। ফোন হারালে বা অন্যের কম্পিউটারে লগইন করে
              থাকলে এটি করুন। পরে আবার Google দিয়ে লগইন করবেন।
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>বাতিল</DialogClose>
            <Button variant="destructive" onClick={logOutEverywhere}>
              লগআউট
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
