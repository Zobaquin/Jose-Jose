"use client";

import Link from "next/link";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export function ReportButton() {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            asChild
            variant="outline"
            size="icon"
            className="absolute bottom-4 left-4 z-10 h-12 w-12 rounded-full bg-background shadow-lg"
          >
            <Link href="/report">
              <FileText className="h-6 w-6" />
            </Link>
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          <p>Submit a Report</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
