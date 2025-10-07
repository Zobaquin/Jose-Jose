"use client";

import { useState, useMemo, useEffect } from "react";
import { SidebarProvider, Sidebar } from "@/components/ui/sidebar";
import { GridMap } from "@/components/grid-map";
import {
  initialFarms,
  initialBatteries,
  initialPriorityLocations,
} from "@/lib/data";
import type { Farm, Battery, PriorityLocation, UserProfile } from "@/lib/types";
import { optimizeEnergyRerouting } from "@/ai/flows/optimize-energy-rerouting";
import type { OptimizeEnergyReroutingOutput } from "@/ai/flows/optimize-energy-rerouting";
import { useToast } from "@/hooks/use-toast";
import { AppSidebar } from "./app-sidebar";
import { Header } from "./header";
import { useDoc, useUser, useFirestore, useMemoFirebase } from "@/firebase";
import { doc, setDoc } from "firebase/firestore";
import turfDistance from "@turf/distance";
import { point } from "@turf/helpers";

const NEARBY_RADIUS_KM = 10;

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
    return doc(firestore, "users", user.uid);
  }, [user, firestore]);

  const { data: userProfile } = useDoc<UserProfile>(userProfileRef);

  const handleAddressSet = async (address: string, coordinates?: [number, number]) => {
    if (!userProfileRef) return;
    
    let homeLocation: {lng: number, lat: number} | null = null;
    
    if (coordinates) {
        homeLocation = { lng: coordinates[0], lat: coordinates[1] };
    } else {
        try {
            const response = await fetch(`/api/geocode?address=${encodeURIComponent(address)}`);
            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || `Failed to geocode address. Status: ${response.status}`);
            }
            const geocoded = await response.json();
            if (geocoded.error) {
                throw new Error(geocoded.error);
            }
            homeLocation = geocoded;
        } catch (error: any) {
            console.error("Error in handleAddressSet geocoding:", error);
            toast({
                variant: "destructive",
                title: "Error Geocoding Address",
                description: error.message || "Could not find coordinates for the address.",
            });
            return; // Stop if geocoding fails
        }
    }

    if (!homeLocation) {
        toast({
            variant: "destructive",
            title: "Error Setting Address",
            description: "Could not determine location from address.",
        });
        return;
    }

    try {
      await setDoc(
        userProfileRef,
        { address, homeLocation },
        { merge: true }
      );
      toast({
        title: "Address Saved",
        description: "Your home location has been set on the map.",
      });
    } catch(error: any) {
        console.error("Error in handleAddressSet saving to Firestore:", error);
        toast({
            variant: "destructive",
            title: "Error Saving Address",
            description: error.message || "Could not save your address to your profile.",
        });
    }
  };

  const nearbyFarms = useMemo(() => {
    if (!userProfile?.homeLocation) return farms;
    const userPoint = point([
      userProfile.homeLocation.lng,
      userProfile.homeLocation.lat,
    ]);
    return farms.filter((farm) => {
      const farmPoint = point([farm.location.lng, farm.location.lat]);
      const distance = turfDistance(userPoint, farmPoint, { units: "kilometers" });
      return distance <= NEARBY_RADIUS_KM;
    });
  }, [userProfile, farms]);

  const nearbyBatteries = useMemo(() => {
    if (!userProfile?.homeLocation) return batteries;
    const userPoint = point([
      userProfile.homeLocation.lng,
      userProfile.homeLocation.lat,
    ]);
    return batteries.filter((battery) => {
      const batteryPoint = point([battery.location.lng, battery.location.lat]);
      const distance = turfDistance(userPoint, batteryPoint, { units: "kilometers" });
      return distance <= NEARBY_RADIUS_KM;
    });
  }, [userProfile, batteries]);

  const handleToggleFarmStatus = (farmId: string) => {
    let targetFarm: Farm | undefined;
    const newFarms = farms.map((f) => {
      if (f.id === farmId) {
        targetFarm = {
          ...f,
          status: f.status === "online" ? "offline" : "online",
        };
        return targetFarm;
      }
      return f;
    });
    setFarms(newFarms);

    if (targetFarm) {
      const newBatteries = batteries.map((b) => {
        if (b.farmId === farmId) {
          return {
            ...b,
            status: targetFarm?.status === "online" ? "idle" : "offline",
          };
        }
        return b;
      });
      setBatteries(newBatteries);
      toast({
        title: `Farm ${targetFarm.name} is now ${targetFarm.status}.`,
        description: `Associated battery is now ${
          targetFarm.status === "online" ? "idle" : "offline"
        }.`,
      });
    }
  };

  const handleSimulateDisruption = async () => {
    setIsOptimizing(true);
    setReroutingPlan(null);
    const disruptedLocation = "Downtown Grid";
    const onlineFarms = nearbyFarms.filter((f) => f.status === "online");
    const onlineBatteries = nearbyBatteries.filter(b => b.status !== 'offline');

    if (onlineFarms.length === 0) {
      toast({
        variant: "destructive",
        title: "Optimization Failed",
        description: "No online farms available to reroute energy.",
      });
      setIsOptimizing(false);
      return;
    }

    toast({
      title: "Simulating Disruption...",
      description: "AI is optimizing the energy grid.",
    });

    try {
      const input = {
        disruptedLocation,
        priorityLocations: priorityLocations.map((p) => p.name),
        availableFarms: onlineFarms.map((f) => ({
          location: f.name,
          capacity: f.capacity,
        })),
        currentBatteryLevels: onlineBatteries.map((b) => ({
          location: b.name,
          level: b.level,
        })),
      };
      const result = await optimizeEnergyRerouting(input);
      setReroutingPlan(result);
      toast({
        title: "Optimization Complete",
        description: "New energy rerouting plan has been generated.",
      });
    } catch (error) {
      console.error("AI optimization failed:", error);
      toast({
        variant: "destructive",
        title: "AI Error",
        description: "Could not generate an energy rerouting plan.",
      });
    } finally {
      setIsOptimizing(false);
    }
  };

  const center = useMemo(() => {
    if (userProfile?.homeLocation) {
        return userProfile.homeLocation
    }
    const allLocations = [
      ...farms.map((f) => f.location),
      ...batteries.map((b) => b.location),
      ...priorityLocations.map((p) => p.location),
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
