'use client';

import { useState, useMemo, useEffect, useCallback } from 'react';
import { SidebarProvider, Sidebar } from '@/components/ui/sidebar';
import { GridMap } from '@/components/grid-map';
import {
  initialFarms,
  initialBatteries,
  initialPriorityLocations,
} from '@/lib/data';
import type { Farm, Battery, PriorityLocation, Report, AISummary } from '@/lib/types';
import { optimizeEnergyRerouting } from '@/ai/flows/optimize-energy-rerouting';
import { summarizeReport } from '@/ai/flows/summarize-report';
import type { OptimizeEnergyReroutingOutput } from '@/ai/flows/optimize-energy-rerouting';
import { AppSidebar } from './app-sidebar';
import { Header } from './header';
import { ReportButton } from './report-button';

const VISUALIZATION_DURATION_MS = 10000;
const SIMULATION_PAUSE_MS = 60000;
const DRAIN_INTERVAL_MS = 3000;
const DRAIN_AMOUNT = 2;
const REPORT_SIMULATION_INTERVAL_MS = 45000; // Every 45 seconds

type SimulationStatus = "analyzing" | "visualizing" | "paused";

export function Dashboard() {
  const [farms, setFarms] = useState<Farm[]>(initialFarms);
  const [batteries, setBatteries] = useState<Battery[]>(initialBatteries);
  const [priorityLocations, setPriorityLocations] = useState<PriorityLocation[]>(
    initialPriorityLocations
  );
  const [reroutingPlan, setReroutingPlan] =
    useState<OptimizeEnergyReroutingOutput | null>(null);
  const [showOptimizationNotification, setShowOptimizationNotification] = useState(false);
  const [hoveredEntityId, setHoveredEntityId] = useState<string | null>(null);
  const [simulationStatus, setSimulationStatus] = useState<SimulationStatus>("paused");
  const [aiSummary, setAiSummary] = useState<AISummary | null>(null);

  // Drain effect for batteries and locations
  useEffect(() => {
    const drainInterval = setInterval(() => {
      let batteryDrained = false;
      
      const newBatteries = batteries.map(b => {
        if (b.status === 'discharging' && b.level > 0) {
          batteryDrained = true;
          return { ...b, level: Math.max(0, b.level - DRAIN_AMOUNT) };
        }
        return b;
      });

      if (batteryDrained) {
        setBatteries(newBatteries);

        const newLocations = priorityLocations.map(loc => {
          const supplyingBattery = newBatteries.find(b => b.id === loc.batteryId);
          if (supplyingBattery && supplyingBattery.status === 'discharging') {
            const newPowerLevel = Math.round((supplyingBattery.level / 100) * 100);
            return { ...loc, powerLevel: newPowerLevel };
          }
          return loc;
        });
        setPriorityLocations(newLocations);
      }
    }, DRAIN_INTERVAL_MS);

    return () => clearInterval(drainInterval);
  }, [batteries, priorityLocations]);

  const handleToggleFarmStatus = (farmId: string) => {
    let targetFarm: Farm | undefined;
    const newFarms = farms.map(f => {
      if (f.id === farmId) {
        targetFarm = {
          ...f,
          status: f.status === 'online' ? 'offline' : 'online',
        };
        return targetFarm;
      }
      return f;
    });
    setFarms(newFarms);

    if (targetFarm) {
      const newBatteries = batteries.map(b => {
        if (b.farmId === farmId) {
          const newStatus = targetFarm?.status === 'online' ? 'idle' : 'discharging';
          return { ...b, status: newStatus };
        }
        return b;
      });
      setBatteries(newBatteries);

      const newLocations = priorityLocations.map(loc => {
        if (targetFarm?.status === 'online' && loc.batteryId === batteries.find(b => b.farmId === farmId)?.id) {
          return {...loc, powerLevel: 100};
        }
        return loc;
      })
      setPriorityLocations(newLocations);
    }
  };

  const handleSimulateDisruption = useCallback(async () => {
    const onlineFarmsForDisruption = farms.filter(f => f.status === 'online');
    if (onlineFarmsForDisruption.length === 0) {
      const offlineFarms = farms.filter(f => f.status === 'offline');
      if (offlineFarms.length > 0) {
        handleToggleFarmStatus(offlineFarms[Math.floor(Math.random() * offlineFarms.length)].id);
      }
      return;
    }
    const farmToDisrupt =
      onlineFarmsForDisruption[
        Math.floor(Math.random() * onlineFarmsForDisruption.length)
      ];

    let simulatedFarms = farms.map(f =>
        f.id === farmToDisrupt.id ? { ...f, status: 'offline' } : f
    );
    let simulatedBatteries = batteries.map(b =>
        b.farmId === farmToDisrupt.id ? { ...b, status: 'discharging' } : b
    );
    
    setFarms(simulatedFarms);
    setBatteries(simulatedBatteries);

    const disruptedLocation = 'Downtown Grid';
    const onlineFarms = simulatedFarms
      .filter(f => f.status === 'online');

    const onlineBatteries = simulatedBatteries
      .filter(b => b.status !== 'offline');

    if (onlineFarms.length === 0) {
      return;
    }

    try {
      const input = {
        disruptedLocation,
        priorityLocations: priorityLocations.map(p => p.name),
        availableFarms: onlineFarms.map(f => ({
          location: f.name,
          capacity: f.capacity,
        })),
        currentBatteryLevels: onlineBatteries.map(b => ({
          location: b.name,
          level: b.level,
        })),
      };
      const result = await optimizeEnergyRerouting(input);
      setReroutingPlan(result);
      setShowOptimizationNotification(true);
      setSimulationStatus("visualizing");
    } catch (error) {
      console.error('AI optimization failed:', error);
      setSimulationStatus("paused");
    }
  }, [farms, batteries, priorityLocations]);

  // Main simulation cycle for energy rerouting
  useEffect(() => {
    let isMounted = true;
  
    const runSimulationCycle = async () => {
      if (!isMounted) return;
  
      setSimulationStatus("analyzing");
      setReroutingPlan(null);
      setShowOptimizationNotification(false);
      await handleSimulateDisruption();
  
      if (!isMounted) return;

      // Visualization phase
      await new Promise(resolve => setTimeout(resolve, VISUALIZATION_DURATION_MS));
      if (!isMounted) return;

      // Pause phase
      setShowOptimizationNotification(false);
      setSimulationStatus("paused");
      await new Promise(resolve => setTimeout(resolve, SIMULATION_PAUSE_MS));
      if (!isMounted) return;
      
      runSimulationCycle();
    };
  
    const initialTimer = setTimeout(runSimulationCycle, 5000);
  
    return () => {
      isMounted = false;
      clearTimeout(initialTimer);
    };
  }, [handleSimulateDisruption]);

  // Report simulation cycle
  useEffect(() => {
    let isMounted = true;

    const simulateReport = async () => {
        if (!isMounted) return;
        const allEntities = [...farms, ...batteries];
        const randomEntity = allEntities[Math.floor(Math.random() * allEntities.length)];
        const entityType = 'capacity' in randomEntity ? 'Farm' : 'Battery';
        const reportDescription = `Simulated issue: ${randomEntity.name} is showing fluctuating power levels.`;
        
        try {
            const result = await summarizeReport({
                reportedBy: "simulation@gridguard.dev",
                entityType: entityType,
                entityName: randomEntity.name,
                reportDescription: reportDescription,
            });

            if (isMounted) {
                setAiSummary({
                    reportId: `sim-${Date.now()}`,
                    summary: result.summary,
                    location: randomEntity.location
                });
            }
        } catch (error) {
            console.error("AI report summarization failed:", error);
        }
    };

    const reportInterval = setInterval(simulateReport, REPORT_SIMULATION_INTERVAL_MS);
    // Run once at the beginning after a short delay
    const initialReportTimer = setTimeout(simulateReport, 7000);

    return () => {
        isMounted = false;
        clearInterval(reportInterval);
        clearTimeout(initialReportTimer);
    };
  }, [farms, batteries]);


  const center = useMemo(() => {
    const allLocations = [
      ...farms.map(f => f.location),
      ...batteries.map(b => b.location),
      ...priorityLocations.map(p => p.location),
    ];
    if (allLocations.length === 0) {
      return { lat: 37.7749, lng: -122.4194 };
    }
    const avgLat =
      allLocations.reduce((sum, loc) => sum + loc.lat, 0) /
      allLocations.length;
    const avgLng =
      allLocations.reduce((sum, loc) => sum + loc.lng, 0) /
      allLocations.length;
    return { lat: avgLat, lng: avgLng };
  }, [farms, batteries, priorityLocations]);

  return (
    <SidebarProvider>
      <div className="grid grid-cols-1 md:grid-cols-[auto_1fr] h-screen w-full bg-background">
        <Sidebar>
          <AppSidebar
            farms={farms}
            batteries={batteries}
            onToggleFarmStatus={handleToggleFarmStatus}
            reroutingPlan={reroutingPlan}
            onHoverEntity={setHoveredEntityId}
            simulationStatus={simulationStatus}
          />
        </Sidebar>
        <div className="flex flex-col h-screen overflow-hidden">
          <Header />
          <main className="flex-1 overflow-hidden relative">
            <GridMap
              farms={farms}
              batteries={batteries}
              priorityLocations={priorityLocations}
              reroutingPlan={reroutingPlan}
              center={center}
              hoveredEntityId={hoveredEntityId}
              showOptimizationNotification={showOptimizationNotification}
              aiSummary={aiSummary}
              onCloseAiSummary={() => setAiSummary(null)}
            />
            <ReportButton />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
