'use client';

import { useState, useMemo, useEffect, useCallback } from 'react';
import { SidebarProvider, Sidebar } from '@/components/ui/sidebar';
import { GridMap } from '@/components/grid-map';
import {
  initialFarms,
  initialBatteries,
  initialPriorityLocations,
} from '@/lib/data';
import type { Farm, Battery, PriorityLocation, UserProfile } from '@/lib/types';
import { optimizeEnergyRerouting } from '@/ai/flows/optimize-energy-rerouting';
import type { OptimizeEnergyReroutingOutput } from '@/ai/flows/optimize-energy-rerouting';
import { useToast } from '@/hooks/use-toast';
import { AppSidebar } from './app-sidebar';
import { Header } from './header';
import { useDoc, useUser, useFirestore, useMemoFirebase } from '@/firebase';
import { doc, setDoc } from 'firebase/firestore';
import turfDistance from '@turf/distance';
import { point } from '@turf/helpers';

const NEARBY_RADIUS_KM = 10;
const SIMULATION_INTERVAL = 3 * 60 * 1000; // 3 minutes

export function Dashboard() {
  const [farms, setFarms] = useState<Farm[]>(initialFarms);
  const [batteries, setBatteries] = useState<Battery[]>(initialBatteries);
  const [priorityLocations] = useState<PriorityLocation[]>(
    initialPriorityLocations
  );
  const [reroutingPlan, setReroutingPlan] =
    useState<OptimizeEnergyReroutingOutput | null>(null);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [hoveredEntityId, setHoveredEntityId] = useState<string | null>(null);
  const { toast } = useToast();

  const { user } = useUser();
  const firestore = useFirestore();

  const userProfileRef = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return doc(firestore, 'users', user.uid);
  }, [user, firestore]);

  const { data: userProfile } = useDoc<UserProfile>(userProfileRef);

  const handleAddressSet = async (
    address: string,
    coordinates: [number, number]
  ) => {
    if (!userProfileRef) return;

    const homeLocation = { lng: coordinates[0], lat: coordinates[1] };

    try {
      await setDoc(userProfileRef, { address, homeLocation }, { merge: true });
      toast({
        title: 'Address Saved',
        description: 'Your home location has been set on the map.',
      });
    } catch (error: any) {
      console.error(
        'Error in handleAddressSet saving to Firestore:',
        error.message,
        error.stack,
        error.cause
      );
      toast({
        variant: 'destructive',
        title: 'Error Saving Address',
        description:
          error.message || 'Could not save your address to your profile.',
      });
    }
  };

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
          return {
            ...b,
            status: targetFarm?.status === 'online' ? 'idle' : 'offline',
          };
        }
        return b;
      });
      setBatteries(newBatteries);
      toast({
        title: `Farm ${targetFarm.name} is now ${targetFarm.status}.`,
        description: `Associated battery is now ${
          targetFarm.status === 'online' ? 'idle' : 'offline'
        }.`,
      });
    }
  };

  const handleSimulateDisruption = useCallback(async () => {
    setIsOptimizing(true);
    setReroutingPlan(null);

    // Find a random online farm to take offline for the simulation
    const onlineFarmsForDisruption = farms.filter(f => f.status === 'online');
    if (onlineFarmsForDisruption.length === 0) {
      toast({
        variant: 'destructive',
        title: 'Simulation Skipped',
        description: 'No online farms to disrupt.',
      });
      setIsOptimizing(false);
      return;
    }
    const farmToDisrupt =
      onlineFarmsForDisruption[
        Math.floor(Math.random() * onlineFarmsForDisruption.length)
      ];

    // Simulate taking it offline
    const simulatedFarms = farms.map(f =>
      f.id === farmToDisrupt.id ? { ...f, status: 'offline' } : f
    );
    const simulatedBatteries = batteries.map(b =>
      b.farmId === farmToDisrupt.id ? { ...b, status: 'offline' } : b
    );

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
      toast({
        variant: 'destructive',
        title: 'Optimization Failed',
        description: 'No online farms available to reroute energy.',
      });
      setIsOptimizing(false);
      return;
    }

    toast({
      title: 'Simulating Disruption...',
      description: `${farmToDisrupt.name} went offline. AI is optimizing the grid.`,
    });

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
      setFarms(simulatedFarms);
      setBatteries(simulatedBatteries);
      setReroutingPlan(result);
      toast({
        title: 'Optimization Complete',
        description: 'New energy rerouting plan has been generated.',
      });
    } catch (error) {
      console.error('AI optimization failed:', error);
      toast({
        variant: 'destructive',
        title: 'AI Error',
        description: 'Could not generate an energy rerouting plan.',
      });
    } finally {
      setIsOptimizing(false);
    }
  }, [farms, batteries, priorityLocations, toast, nearbyFarms, nearbyBatteries]);

  useEffect(() => {
    // Run simulation on mount
    handleSimulateDisruption();
    // Then run simulation every 3 minutes
    const intervalId = setInterval(handleSimulateDisruption, SIMULATION_INTERVAL);
    return () => clearInterval(intervalId); // Cleanup interval on unmount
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
            onSimulateDisruption={handleSimulateDisruption}
            isOptimizing={isOptimizing}
            reroutingPlan={reroutingPlan}
            onHoverEntity={setHoveredEntityId}
          />
        </Sidebar>
        <div className="flex flex-col h-screen overflow-hidden">
          <Header />
          <main className="flex-1 overflow-hidden relative">
            <GridMap
              farms={nearbyFarms}
              batteries={nearbyBatteries}
              priorityLocations={priorityLocations}
              reroutingPlan={reroutingPlan}
              center={center}
              hoveredEntityId={hoveredEntityId}
              homeLocation={userProfile?.homeLocation}
              userAddress={userProfile?.address}
              onAddressSelect={handleAddressSet}
            />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
