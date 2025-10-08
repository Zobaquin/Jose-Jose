"use client";

import type { FC } from "react";
import {
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
} from "@/components/ui/sidebar";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardDescription,
} from "@/components/ui/card";
import {
  Wind,
  Battery as BatteryIcon,
  Bot,
  Zap,
  ChevronRight,
  Droplets,
  Loader,
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { Farm, Battery } from "@/lib/types";
import type { OptimizeEnergyReroutingOutput } from "@/ai/flows/optimize-energy-rerouting";
import { StatusBadge } from "./status-badge";
import { Switch } from "./ui/switch";
import { Separator } from "./ui/separator";
import { Badge } from "./ui/badge";

interface AppSidebarProps {
  farms: Farm[];
  batteries: Battery[];
  onToggleFarmStatus: (farmId: string) => void;
  reroutingPlan: OptimizeEnergyReroutingOutput | null;
  onHoverEntity: (id: string | null) => void;
  simulationStatus: "analyzing" | "visualizing" | "paused";
}

const EntityCard = ({
  name,
  status,
  children,
  icon,
  onToggle,
  isOnline,
  onMouseEnter,
  onMouseLeave,
}: {
  name: string;
  status: string;
  children: React.ReactNode;
  icon: React.ReactNode;
  onToggle?: () => void;
  isOnline?: boolean;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}) => (
  <Card onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>
    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
      <CardTitle className="text-sm font-medium font-body flex items-center gap-2">
        {icon}
        {name}
      </CardTitle>
      {onToggle !== undefined && (
        <Switch checked={isOnline} onCheckedChange={onToggle} />
      )}
    </CardHeader>
    <CardContent>
      <div className="flex items-center space-x-2">
        <StatusBadge status={status} />
      </div>
      <div className="mt-2 text-xs text-muted-foreground">{children}</div>
    </CardContent>
  </Card>
);

const SimulationFooter = ({ status }: { status: AppSidebarProps["simulationStatus"] }) => {
  let text = "Siguiente simulación en progreso...";
  let showLoader = false;

  switch (status) {
    case "analyzing":
      text = "Analizando la red...";
      showLoader = true;
      break;
    case "visualizing":
      text = "Mostrando plan de optimización...";
      showLoader = false;
      break;
    case "paused":
      text = "Pausa de simulación...";
      showLoader = false;
      break;
  }

  return (
    <div className="flex items-center justify-center gap-2">
      {showLoader && <Loader className="h-4 w-4 animate-spin" />}
      <p className="text-xs text-muted-foreground text-center">
        {text}
      </p>
    </div>
  );
};

export const AppSidebar: FC<AppSidebarProps> = ({
  farms,
  batteries,
  onToggleFarmStatus,
  reroutingPlan,
  onHoverEntity,
  simulationStatus,
}) => {
  return (
    <div className="flex h-full flex-col">
      <SidebarHeader className="border-b">
        <div className="flex items-center gap-2 p-2">
          <Zap className="h-6 w-6 text-primary" />
          <h1 className="text-xl font-semibold font-headline">GridGuard</h1>
        </div>
      </SidebarHeader>
      <SidebarContent asChild>
        <ScrollArea>
          <SidebarGroup>
            <SidebarGroupLabel>Farms</SidebarGroupLabel>
            <div className="flex flex-col gap-2">
              {farms.map((farm) => (
                <EntityCard
                  key={farm.id}
                  name={farm.name}
                  status={farm.status}
                  icon={<Wind className="h-4 w-4" />}
                  onToggle={() => onToggleFarmStatus(farm.id)}
                  isOnline={farm.status === "online"}
                  onMouseEnter={() => onHoverEntity(farm.id)}
                  onMouseLeave={() => onHoverEntity(null)}
                >
                  <p>Capacity: {farm.capacity} MW</p>
                </EntityCard>
              ))}
            </div>
          </SidebarGroup>

          <SidebarGroup>
            <SidebarGroupLabel>Batteries</SidebarGroupLabel>
            <div className="flex flex-col gap-2">
              {batteries.map((battery) => (
                <EntityCard
                  key={battery.id}
                  name={battery.name}
                  status={battery.status}
                  icon={<BatteryIcon className="h-4 w-4" />}
                  onMouseEnter={() => onHoverEntity(battery.id)}
                  onMouseLeave={() => onHoverEntity(null)}
                >
                  <p>Level: {battery.level}%</p>
                  <p>
                    Connected Farm:{" "}
                    {farms.find((f) => f.id === battery.farmId)?.name || "N/A"}
                  </p>
                </EntityCard>
              ))}
            </div>
          </SidebarGroup>

          {reroutingPlan && (
            <SidebarGroup>
              <SidebarGroupLabel>AI Rerouting Plan</SidebarGroupLabel>
              <Card className="bg-secondary/50">
                <CardHeader>
                  <CardTitle className="text-base font-headline flex items-center gap-2">
                    <Bot className="h-5 w-5" />
                    Optimization Result
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {reroutingPlan.overallAssessment}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <h4 className="font-semibold mb-2 text-sm">Rerouting</h4>
                    <ul className="space-y-2 text-xs">
                      {reroutingPlan.reroutingPlan.map((plan, i) => (
                        <li key={i} className="flex items-center gap-2">
                          <Wind className="h-4 w-4 text-muted-foreground" />
                          <span>{plan.farmLocation}</span>
                          <ChevronRight className="h-4 w-4 text-primary" />
                          <span>{plan.priorityLocation}</span>
                          <Badge variant="outline">{plan.energyAmount} MW</Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <Separator />
                  <div>
                    <h4 className="font-semibold mb-2 text-sm">
                      Battery Drain
                    </h4>
                    <ul className="space-y-2 text-xs">
                      {reroutingPlan.estimatedBatteryDrain.map((drain, i) => (
                        <li key={i} className="flex items-center gap-2">
                           <Droplets className="h-4 w-4 text-muted-foreground" />
                           <span>{drain.location}:</span>
                           <span className="font-bold">{drain.drain}%</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </CardContent>
              </Card>
            </SidebarGroup>
          )}
        </ScrollArea>
      </SidebarContent>

      <SidebarFooter className="border-t p-4 space-y-2">
        <SimulationFooter status={simulationStatus} />
      </SidebarFooter>
    </div>
  );
};
