"use client";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { Zap } from "lucide-react";
import { UserButton } from "./user-button";

export function Header() {
  return (
    <header className="flex h-14 items-center gap-4 border-b bg-background/95 px-4 lg:h-[60px] lg:px-6 sticky top-0 z-10 backdrop-blur-sm">
      <SidebarTrigger className="md:hidden" />
      <div className="flex items-center gap-2 md:hidden">
        <Zap className="h-6 w-6 text-primary" />
        <h1 className="text-xl font-semibold font-headline">
          GridGuard
        </h1>
      </div>
      <div className="w-full flex-1">
        <p className="text-sm text-muted-foreground hidden md:block">
          Real-time energy grid monitoring and AI-powered optimization.
        </p>
      </div>
      <UserButton />
    </header>
  );
}
