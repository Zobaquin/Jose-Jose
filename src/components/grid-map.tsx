"use client";

import {
  APIProvider,
  Map,
  AdvancedMarker,
  InfoWindow,
  Pin,
} from "@vis.gl/react-google-maps";
import type { FC } from "react";
import { useState, useCallback } from "react";
import {
  WindTurbine,
  BatteryFull,
  Hospital,
  School,
  Building,
} from "lucide-react";
import { StatusBadge } from "./status-badge";
import type { Farm, Battery, PriorityLocation, Location } from "@/lib/types";
import type { OptimizeEnergyReroutingOutput } from "@/ai/flows/optimize-energy-rerouting";

type Entity = (Farm & { type: "farm" }) | (Battery & { type: "battery" }) | (PriorityLocation & { type: "location" });

interface GridMapProps {
  farms: Farm[];
  batteries: Battery[];
  priorityLocations: PriorityLocation[];
  reroutingPlan: OptimizeEnergyReroutingOutput | null;
  center: Location;
}

const getEntityIcon = (entity: Entity) => {
  if (entity.type === "farm") return <WindTurbine className="h-5 w-5 text-white" />;
  if (entity.type === "battery") return <BatteryFull className="h-5 w-5 text-white" />;
  if (entity.type === "location") {
      if (entity.name.toLowerCase().includes('hospital')) return <Hospital className="h-5 w-5 text-white"/>
      if (entity.name.toLowerCase().includes('school')) return <School className="h-5 w-5 text-white"/>
      return <Building className="h-5 w-5 text-white"/>
  }
  return null;
};

const getPinColor = (entity: Entity) => {
    if (entity.type === 'farm') {
        if(entity.status === 'online') return '#16a34a'; // green
        if(entity.status === 'maintenance') return '#f97316'; // orange
        return '#dc2626'; // red
    }
    if (entity.type === 'battery') {
        if(entity.status !== 'offline') return '#2563eb'; // blue
        return '#dc2626'; // red
    }
    return '#4b5563'; // gray
}

export const GridMap: FC<GridMapProps> = ({
  farms,
  batteries,
  priorityLocations,
  center,
}) => {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const [selectedEntity, setSelectedEntity] = useState<Entity | null>(null);

  const handleMarkerClick = useCallback((entity: Entity) => {
    setSelectedEntity(entity);
  }, []);

  const handleInfoWindowClose = useCallback(() => {
    setSelectedEntity(null);
  }, []);

  if (!apiKey) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-muted">
        <p className="text-destructive-foreground bg-destructive p-4 rounded-md">
          Google Maps API key is missing.
        </p>
      </div>
    );
  }
  
  const allEntities: Entity[] = [
      ...farms.map(f => ({...f, type: 'farm' as const})),
      ...batteries.map(b => ({...b, type: 'battery' as const})),
      ...priorityLocations.map(p => ({...p, type: 'location' as const})),
  ]

  return (
    <div className="h-full w-full">
      <APIProvider apiKey={apiKey}>
        <Map
          mapId="gridguard-map"
          center={center}
          zoom={13}
          gestureHandling={"greedy"}
          disableDefaultUI={true}
          mapTypeControl={false}
          streetViewControl={false}
          fullscreenControl={false}
        >
          {allEntities.map((entity) => (
            <AdvancedMarker
              key={`${entity.type}-${entity.id}`}
              position={entity.location}
              onClick={() => handleMarkerClick(entity)}
            >
              <Pin background={getPinColor(entity)} glyph={getEntityIcon(entity)} borderColor={getPinColor(entity)} />
            </AdvancedMarker>
          ))}
          {selectedEntity && (
            <InfoWindow
              position={selectedEntity.location}
              onCloseClick={handleInfoWindowClose}
            >
              <div className="p-2 font-body">
                <h3 className="font-bold text-base font-headline mb-1">{selectedEntity.name}</h3>
                {selectedEntity.type === 'farm' && (
                  <>
                    <StatusBadge status={selectedEntity.status} />
                    <p className="text-sm mt-2">Capacity: {selectedEntity.capacity} MW</p>
                  </>
                )}
                {selectedEntity.type === 'battery' && (
                  <>
                    <StatusBadge status={selectedEntity.status} />
                    <p className="text-sm mt-2">Level: {selectedEntity.level}%</p>
                  </>
                )}
                {selectedEntity.type === 'location' && (
                    <p className="text-sm mt-1">Demand: {selectedEntity.demand} MW</p>
                )}
              </div>
            </InfoWindow>
          )}
        </Map>
      </APIProvider>
    </div>
  );
};
