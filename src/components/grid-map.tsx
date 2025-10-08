'use client';

import type { FC } from 'react';
import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Map, {
  Marker,
  Popup,
  Source,
  Layer,
  type MapRef,
} from 'react-map-gl';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';

import { lineString } from '@turf/helpers';
import turfLength from '@turf/length';
import {
  Wind,
  BatteryFull,
  Hospital,
  School,
  Building,
  Home,
  Bot,
  X,
} from 'lucide-react';
import { StatusBadge } from './status-badge';
import type { Farm, Battery, PriorityLocation, Location, AISummary } from '@/lib/types';
import type { OptimizeEnergyReroutingOutput } from '@/ai/flows/optimize-energy-rerouting';
import { Pin } from './ui/pin';
import type { LineLayer } from 'react-map-gl';
import { initialBatteries, initialFarms } from '@/lib/data';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';

type Entity =
  | (Farm & { type: 'farm' })
  | (Battery & { type: 'battery' })
  | (PriorityLocation & { type: 'location' });

interface GridMapProps {
  farms: Farm[];
  batteries: Battery[];
  priorityLocations: PriorityLocation[];
  reroutingPlan: OptimizeEnergyReroutingOutput | null;
  center: Location;
  hoveredEntityId: string | null;
  homeLocation?: Location | null;
  showOptimizationNotification: boolean;
  aiSummary: AISummary | null;
  onCloseAiSummary: () => void;
}

const getEntityIcon = (entity: Entity) => {
  if (entity.type === 'farm') return <Wind className="h-5 w-5 text-white" />;
  if (entity.type === 'battery')
    return <BatteryFull className="h-5 w-5 text-white" />;
  if (entity.type === 'location') {
    if (entity.name.toLowerCase().includes('hospital'))
      return <Hospital className="h-5 w-5 text-white" />;
    if (entity.name.toLowerCase().includes('school'))
      return <School className="h-5 w-5 text-white" />;
    return <Building className="h-5 w-5 text-white" />;
  }
  return null;
};

const getPinColor = (entity: Entity) => {
  if (entity.type === 'farm') {
    if (entity.status === 'online') return '#16a34a'; // green
    if (entity.status === 'maintenance') return '#f97316'; // orange
    return '#dc2626'; // red
  }
  if (entity.type === 'battery') {
    if (entity.status === 'discharging') return '#facc15'; // yellow
    if (entity.status !== 'offline') return '#2563eb'; // blue
    return '#dc2626'; // red
  }
  if (entity.type === 'location') {
    const powerLevel = entity.powerLevel || 0;
    if (powerLevel > 70) return '#16a34a'; // green
    if (powerLevel > 30) return '#f97316'; // orange
    return '#dc2626'; // red
  }
  return '#888888'; // default grey
};

const reroutingLineLayer: LineLayer = {
  id: 'rerouting-lines',
  type: 'line',
  paint: {
    'line-color': '#000000',
    'line-width': 2,
    'line-dasharray': [2, 2],
  },
};

const connectionLineLayer: LineLayer = {
    id: 'connection-lines',
    type: 'line',
    paint: {
      'line-width': 2,
      'line-color': [
        'match',
        ['get', 'status'],
        'online', '#16a34a', // green
        'offline', '#dc2626', // red
        'maintenance', '#f97316', // orange
        '#888888' // default grey
      ],
       'line-dasharray': [
        'case',
        ['!=', ['get', 'status'], 'online'],
        ['literal', [2, 2]],
        ['literal', [1, 0]]
      ]
    }
  };
  
const batteryLocationConnectionLineLayer: LineLayer = {
    id: 'battery-location-connection-lines',
    type: 'line',
    paint: {
        'line-width': 1.5,
        'line-color': '#9ca3af', // gray-400
        'line-dasharray': [3, 3]
    }
};

const HomeMarker = ({ homeLocation, mapRef }: { homeLocation: Location, mapRef: React.RefObject<MapRef> }) => {
  const markerRef = useRef<mapboxgl.Marker | null>(null);
  const elRef = useRef(document.createElement('div'));

  useEffect(() => {
    const map = mapRef.current?.getMap();
    if (!map) return;

    const addMarker = () => {
      if (!markerRef.current) {
        markerRef.current = new mapboxgl.Marker(elRef.current)
          .setLngLat([homeLocation.lng, homeLocation.lat])
          .addTo(map);
      }
    };

    if (map.isStyleLoaded()) {
      addMarker();
    } else {
      map.once('load', addMarker);
    }
    
    return () => {
      markerRef.current?.remove();
      markerRef.current = null;
    }
  }, [mapRef, homeLocation]);

  return createPortal(
    <Pin color="#fb923c" className="w-10 h-10">
      <Home className="h-6 w-6 text-white" />
    </Pin>,
    elRef.current
  );
};

export const GridMap: FC<GridMapProps> = ({
  farms,
  batteries,
  priorityLocations,
  reroutingPlan,
  center,
  hoveredEntityId,
  homeLocation,
  showOptimizationNotification,
  aiSummary,
  onCloseAiSummary
}) => {
  const apiKey = process.env.NEXT_PUBLIC_MAPBOX_API_KEY;
  const [selectedEntity, setSelectedEntity] = useState<Entity | null>(null);
  const mapRef = useRef<MapRef>(null);

  const allFarmsAndBatteriesForRerouting = useMemo(
    () => [...initialFarms, ...initialBatteries],
    []
  );

  const handleMarkerClick = useCallback((entity: Entity) => {
    setSelectedEntity(entity);
  }, []);

  const handleInfoWindowClose = useCallback(() => {
    setSelectedEntity(null);
  }, []);

  const farmBatteryConnectionsGeoJSON = useMemo(() => {
    const features = farms.map(farm => {
      const battery = batteries.find(b => b.farmId === farm.id);
      if (!battery) return null;

      const from = [farm.location.lng, farm.location.lat];
      const to = [battery.location.lng, battery.location.lat];
      const line = lineString([from, to], {
        farmId: farm.id,
        batteryId: battery.id,
        status: farm.status,
      });
      return line;
    }).filter(Boolean);

    return {
      type: 'FeatureCollection',
      features,
    };
  }, [farms, batteries]);

  const batteryLocationConnectionsGeoJSON = useMemo(() => {
    const features = priorityLocations.map(loc => {
        const battery = batteries.find(b => b.id === loc.batteryId);
        if (!battery) return null;

        const from = [battery.location.lng, battery.location.lat];
        const to = [loc.location.lng, loc.location.lat];
        const line = lineString([from, to], {
            batteryId: battery.id,
            locationId: loc.id,
        });
        return line;
    }).filter(Boolean);

    return {
        type: 'FeatureCollection',
        features,
    };
}, [batteries, priorityLocations]);

  const reroutingGeoJSON = useMemo(() => {
    if (!reroutingPlan) return null;

    const features = reroutingPlan.reroutingPlan
      .map(plan => {
        const fromEntity = allFarmsAndBatteriesForRerouting.find(
          f => f.name === plan.farmLocation
        );
        const toLocation = priorityLocations.find(
          p => p.name === plan.priorityLocation
        );

        if (fromEntity && toLocation) {
          const from = [fromEntity.location.lng, fromEntity.location.lat];
          const to = [toLocation.location.lng, toLocation.location.lat];
          const line = lineString([from, to]);
          const length = turfLength(line, { units: 'kilometers' });
          return {
            type: 'Feature',
            geometry: {
              type: 'LineString',
              coordinates: [from, to],
            },
            properties: {
              ...plan,
              length,
            },
          };
        }
        return null;
      })
      .filter(Boolean);

    return {
      type: 'FeatureCollection',
      features,
    };
  }, [reroutingPlan, priorityLocations, allFarmsAndBatteriesForRerouting]);

  useEffect(() => {
    if (!reroutingPlan || !mapRef.current) return;

    let animationFrameId: number;
    let offset = 0;
    const map = mapRef.current.getMap();

    function animateDash() {
      offset += 0.1;
      if (map.getLayer(reroutingLineLayer.id)) {
        map.setPaintProperty(reroutingLineLayer.id, 'line-dasharray', [0.2, 2]);
        map.setPaintProperty(reroutingLineLayer.id, 'line-offset', offset);
      }
      animationFrameId = requestAnimationFrame(animateDash);
    }

    if (map.isStyleLoaded()) {
        animateDash();
    } else {
        map.once('load', animateDash);
    }

    return () => cancelAnimationFrame(animationFrameId);
}, [reroutingPlan]);

  if (!apiKey) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-muted">
        <p className="text-destructive-foreground bg-destructive p-4 rounded-md">
          Mapbox API key is not configured.
        </p>
      </div>
    );
  }

  const allEntities: Entity[] = [
    ...farms.map(f => ({ ...f, type: 'farm' as const })),
    ...batteries.map(b => ({ ...b, type: 'battery' as const })),
    ...priorityLocations.map(p => ({ ...p, type: 'location' as const })),
  ];

  return (
    <div className="h-full w-full relative">
      <Map
        ref={mapRef}
        mapboxAccessToken={apiKey}
        initialViewState={{
          longitude: center.lng,
          latitude: center.lat,
          zoom: 11,
        }}
        style={{ width: '100%', height: '100%' }}
        mapStyle="mapbox://styles/mapbox/light-v11"
        key={`${center.lat}-${center.lng}`}
      >
        <Source id="connections-source" type="geojson" data={farmBatteryConnectionsGeoJSON}>
            <Layer {...connectionLineLayer} />
        </Source>

        <Source id="battery-location-connections-source" type="geojson" data={batteryLocationConnectionsGeoJSON}>
            <Layer {...batteryLocationConnectionLineLayer} />
        </Source>

        {allEntities.map(entity => (
          <Marker
            key={`${entity.type}-${entity.id}`}
            longitude={entity.location.lng}
            latitude={entity.location.lat}
            onClick={e => {
              e.originalEvent.stopPropagation();
              handleMarkerClick(entity);
            }}
          >
            <Pin color={getPinColor(entity)} isHovered={entity.id === hoveredEntityId}>
              {getEntityIcon(entity)}
            </Pin>
          </Marker>
        ))}
        
        {homeLocation && <HomeMarker homeLocation={homeLocation} mapRef={mapRef} />}


        {selectedEntity && (
          <Popup
            longitude={selectedEntity.location.lng}
            latitude={selectedEntity.location.lat}
            onClose={handleInfoWindowClose}
            closeOnClick={false}
            anchor="bottom"
            offset={30}
          >
            <div className="p-2 font-body">
              <h3 className="font-bold text-base font-headline mb-1">
                {selectedEntity.name}
              </h3>
              {selectedEntity.type === 'farm' && (
                <>
                  <StatusBadge status={selectedEntity.status} />
                  <p className="text-sm mt-2">
                    Capacity: {selectedEntity.capacity} MW
                  </p>
                </>
              )}
              {selectedEntity.type === 'battery' && (
                <>
                  <StatusBadge status={selectedEntity.status} />
                  <p className="text-sm mt-2">Level: {selectedEntity.level}%</p>
                </>
              )}
              {selectedEntity.type === 'location' && (
                 <>
                  <p className="text-sm mt-1">Demand: {selectedEntity.demand} MW</p>
                  <p className="text-sm mt-1">Power: {selectedEntity.powerLevel}%</p>
                </>
              )}
            </div>
          </Popup>
        )}
        {reroutingGeoJSON && (
          <Source id="rerouting-source" type="geojson" data={reroutingGeoJSON}>
            <Layer {...reroutingLineLayer} />
          </Source>
        )}
        {aiSummary && (
          <Popup
            longitude={aiSummary.location.lng}
            latitude={aiSummary.location.lat}
            onClose={onCloseAiSummary}
            closeOnClick={false}
            anchor="top"
            offset={30}
          >
            <Card className="max-w-sm border-blue-500 border-2">
              <CardHeader className='pb-2'>
                <CardTitle className="text-sm flex items-center gap-2">
                  <Bot className="h-4 w-4 text-blue-500" />
                  AI Report Summary
                  <Button variant="ghost" size="icon" className="h-6 w-6 ml-auto" onClick={onCloseAiSummary}>
                     <X className="h-4 w-4" />
                  </Button>
                </CardTitle>
              </CardHeader>
              <CardContent className='pb-4'>
                <p className="text-xs">{aiSummary.summary}</p>
              </CardContent>
            </Card>
          </Popup>
        )}
      </Map>
       {showOptimizationNotification && (
        <div className="absolute bottom-4 right-4 z-10">
          <Card className="max-w-sm">
            <CardHeader>
              <CardTitle>Optimization Complete</CardTitle>
              <CardDescription>New energy rerouting plan has been generated.</CardDescription>
            </CardHeader>
          </Card>
        </div>
      )}
    </div>
  );
};
