"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Logo, LogoMark } from "@/components/brand/logo";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { isActivePath, navigation, type NavItem } from "@/config/nav";
import { ActiveSessionSidebarCard } from "@/features/focus/active-session-indicator";

function NavGroup({ label, items }: { label?: string; items: NavItem[] }) {
  const pathname = usePathname();
  const { isMobile, setOpenMobile } = useSidebar();
  if (items.length === 0) return null;

  return (
    <SidebarGroup>
      {label && <SidebarGroupLabel>{label}</SidebarGroupLabel>}
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map((item) => {
            const active = isActivePath(pathname, item.href);
            return (
              <SidebarMenuItem key={item.href}>
                <SidebarMenuButton asChild isActive={active} tooltip={item.title}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => isMobile && setOpenMobile(false)}
                  >
                    <item.icon />
                    <span>{item.title}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

export function AppSidebar() {
  const { state } = useSidebar();

  return (
    <Sidebar collapsible="icon" variant="sidebar">
      <SidebarHeader className="h-14 justify-center">
        <Link href="/dashboard" className="flex items-center rounded-lg px-1.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          {state === "collapsed" ? <LogoMark className="size-7" /> : <Logo />}
        </Link>
      </SidebarHeader>
      <SidebarContent className="scrollbar-thin">
        <NavGroup items={navigation.main} />
        <NavGroup label="Study tools" items={navigation.tools} />
      </SidebarContent>
      <SidebarFooter>
        <ActiveSessionSidebarCard />
        <NavGroup items={navigation.system} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
