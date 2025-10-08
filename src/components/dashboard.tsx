'use client';

import { useState, useMemo, useEffect, useCallback } from 'react';
import { SidebarProvider, Sidebar } from '@/components/ui/sidebar';
import { GridMap } from '@/components/grid-map';
import {
  initialFarms,
  initialBatteries,
  initialPriorityLocations,
} from '@/lib/data';
import type { Farm, Battery, PriorityLocation, UserProfile, Report, AISummary } from '@/lib/types';
import { optimizeEnergyRerouting } from '@/ai/flows/optimize-energy-rerouting';
import { summarizeReport } from '@/ai/flows/summarize-report';
import type { OptimizeEnergyReroutingOutput } from '@/ai/flows/optimize-energy-rerouting';
import { AppSidebar } from './app-sidebar';
import { Header } from './header';
import { useUser, useFirestore, useMemoFirebase, useDoc, useCollection } from '@/firebase';
import { collection, doc, orderBy, query, limit } from 'firebase/firestore';
import turfDistance from '@turf/distance';
import { point } from '@turf/helpers';
import { ReportButton } from './report-button';
import { VerifyEmailBanner } from './verify-email-banner';

const NEARBY_RADIUS_KM = 10;
const VISUALIZATION_DURATION_MS = 10000;
const SIMULATION_PAUSE_MS = 60000; 
const DRAIN_INTERVAL_MS = 3000; // Battery drains every 3 seconds
const DRAIN_AMOUNT = 2; // Battery drains by 2% each time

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


  const { user } = useUser();
  const firestore = useFirestore();

  const userProfileRef = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return doc(firestore, 'users', user.uid);
  }, [user, firestore]);

  const { data: userProfile } = useDoc<UserProfile>(userProfileRef);
  
  const reportsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, 'reports'), orderBy('timestamp', 'desc'), limit(1));
  }, [firestore, user]);

  const { data: latestReport } = useCollection<Report>(reportsQuery);

  useEffect(() => {
    if (latestReport && latestReport.length > 0 && user) {
      const report = latestReport[0];

      // Prevent processing the same report multiple times
      if (aiSummary?.reportId === report.id) return;
      
      const entity = report.entityType === 'Farm'
        ? farms.find(f => f.id === report.entityId)
        : batteries.find(b => b.id === report.entityId);

      if (entity) {
        summarizeReport({
          reportedBy: report.reportedBy,
          entityType: report.entityType,
          entityName: entity.name,
          reportDescription: report.description,
        }).then(result => {
          setAiSummary({
            reportId: report.id,
            summary: result.summary,
            location: entity.location
          });
        });
      }
    }
  }, [latestReport, user, farms, batteries, aiSummary]);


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

  const nearbyFarms = useMemo(() => {
    if (!userProfile?.homeLocation) return farms;
    const userPoint = point([
      userProfile.homeLocation.lng,
      userProfile.homeLocation.lat,
    ]);
    return farms.filter(farm => {
      const farmPoint = point([farm.location.lng, farm.location.lat]);
      const distance = turfDistance(userPoint, farmPoint, {
        units: 'kilometers',
      });
      return distance <= NEARBY_RADIUS_KM;
    });
  }, [userProfile, farms]);

  const nearbyBatteries = useMemo(() => {
    if (!userProfile?.homeLocation) return batteries;
    const userPoint = point([
      userProfile.homeLocation.lng,
      userProfile.homeLocation.lat,
    ]);
    return batteries.filter(battery => {
      const batteryPoint = point([battery.location.lng, battery.location.lat]);
      const distance = turfDistance(userPoint, batteryPoint, {
        units: 'kilometers',
      });
      return distance <= NEARBY_RADIUS_KM;
    });
  }, [userProfile, batteries]);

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
      .filter(f => f.status === 'online')
      .filter(f =>
        nearbyFarms.some(nearbyFarm => nearbyFarm.id === f.id)
      );

    const onlineBatteries = simulatedBatteries
      .filter(b => b.status !== 'offline')
      .filter(b =>
        nearbyBatteries.some(nearbyBattery => nearbyBattery.id === b.id)
      );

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
      setSimulationStatus("paused"); // Go back to paused on error
    }
  }, [farms, batteries, priorityLocations, nearbyFarms, nearbyBatteries, handleToggleFarmStatus]);

  useEffect(() => {
    let isMounted = true;
  
    const runSimulationCycle = async () => {
      if (!isMounted) return;
  
      setSimulationStatus("analyzing");
      setReroutingPlan(null);
      setShowOptimizationNotification(false);
      await handleSimulateDisruption();
  
      if (!isMounted) return;

      const visualizationTimer = setTimeout(() => {
        if (!isMounted) return;
        setShowOptimizationNotification(false);
        setSimulationStatus("paused");
        
        const pauseTimer = setTimeout(() => {
          if (!isMounted) return;
          runSimulationCycle();
        }, SIMULATION_PAUSE_MS);

        // Store pauseTimer to clear it on unmount
        // This part of logic could be improved if we store timers in a ref
      }, VISUALIZATION_DURATION_MS);
    };
  
    // Start the first cycle after a short delay
    const initialTimer = setTimeout(runSimulationCycle, 5000);
  
    return () => {
      isMounted = false;
      // This cleanup is basic. For more complex scenarios, you'd want to manage timers more carefully.
      clearTimeout(initialTimer);
    };
  }, [handleSimulateDisruption]);


  const center = useMemo(() => {
    if (userProfile?.homeLocation) {
      return userProfile.homeLocation;
    }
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
  }, [farms, batteries, priorityLocations, userProfile]);

  return (
    <SidebarProvider>
      <div className="grid grid-cols-1 md:grid-cols-[auto_1fr] h-screen w-full bg-background">
        <Sidebar>
          <AppSidebar
            farms={nearbyFarms}
            batteries={nearbyBatteries}
            onToggleFarmStatus={handleToggleFarmStatus}
            reroutingPlan={reroutingPlan}
            onHoverEntity={setHoveredEntityId}
            simulationStatus={simulationStatus}
          />
        </Sidebar>
        <div className="flex flex-col h-screen overflow-hidden">
          <Header />
          <main className="flex-1 overflow-hidden relative">
            {user && !user.emailVerified && <VerifyEmailBanner />}
            <GridMap
              farms={nearbyFarms}
              batteries={nearbyBatteries}
              priorityLocations={priorityLocations}
              reroutingPlan={reroutingPlan}
              center={center}
              hoveredEntityId={hoveredEntityId}
              homeLocation={userProfile?.homeLocation}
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
