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
  useControl,
  ControlPosition,
} from 'react-map-gl';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import MapboxGeocoder from '@mapbox/mapbox-gl-geocoder';
import '@mapbox/mapbox-gl-geocoder/dist/mapbox-gl-geocoder.css';

import { lineString } from '@turf/helpers';
import turfLength from '@turf/length';
import {
  Wind,
  BatteryFull,
  Hospital,
  School,
  Building,
  Home,
  MapPin,
} from 'lucide-react';
import { StatusBadge } from './status-badge';
import type { Farm, Battery, PriorityLocation, Location } from '@/lib/types';
import type { OptimizeEnergyReroutingOutput } from '@/ai/flows/optimize-energy-rerouting';
import { Pin } from './ui/pin';
import type { LineLayer } from 'react-map-gl';
import { initialBatteries, initialFarms } from '@/lib/data';
import { useToast } from '@/hooks/use-toast';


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
  userAddress?: string | null;
  onAddressSelect: (address: string, coordinates: [number, number]) => void;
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
    if (entity.status !== 'offline') return '#2563eb'; // blue
    return '#dc2626'; // red
  }
  return '#4b5563'; // gray
};

const lineLayer: LineLayer = {
  id: 'rerouting-lines',
  type: 'line',
  paint: {
    'line-color': '#facc15',
    'line-width': 2,
    'line-dasharray': [2, 2],
  },
};

const GeocoderControl = (props: {
  mapboxAccessToken: string;
  position: ControlPosition;
  onResult: (e: any) => void;
  onResults: (e: any) => void;
  onClear: () => void;
  onError: (e: any) => void;
}) => {
  useControl<MapboxGeocoder>(
    () => {
      const ctrl = new MapboxGeocoder({
        ...props,
        marker: false,
        accessToken: props.mapboxAccessToken,
      });
      ctrl.on('result', props.onResult);
      ctrl.on('results', props.onResults);
      ctrl.on('clear', props.onClear);
      ctrl.on('error', props.onError);
      return ctrl;
    },
    {
      position: props.position,
    }
  );

  return null;
};


const HomeMarker = ({ homeLocation }: { homeLocation: Location }) => {
    const mapRef = useMap();
    const markerContainer = useMemo(() => {
      const el = document.createElement('div');
      return el;
    }, []);
  
    useEffect(() => {
      if (!mapRef?.current || !homeLocation) return;
      const map = mapRef.current.getMap();
  
      const marker = new mapboxgl.Marker({
        element: markerContainer,
        zIndex: 10
      })
        .setLngLat([homeLocation.lng, homeLocation.lat])
        .addTo(map);
  
      return () => {
        marker.remove();
      };
    }, [mapRef, homeLocation, markerContainer]);
  
    return createPortal(
      <Pin color="#fb923c" className="w-10 h-10">
        <Home className="h-6 w-6 text-white" />
      </Pin>,
      markerContainer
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
  userAddress,
  onAddressSelect
}) => {
  const apiKey = process.env.NEXT_PUBLIC_MAPBOX_API_KEY;
  const [selectedEntity, setSelectedEntity] = useState<Entity | null>(null);
  const mapRef = useRef<MapRef>(null);
  const { toast } = useToast();
  const [geocoderResults, setGeocoderResults] = useState<any[]>([]);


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

  const handleGeocodeError = useCallback((error: any) => {
    console.error("Geocoder error:", error);
    toast({
      variant: "destructive",
      title: "Address not found",
      description: "Could not find the specified address. Please try again.",
    });
  }, [toast]);
  
  const handleSelectResult = useCallback((result: any) => {
    onAddressSelect(result.place_name, result.center);
    setGeocoderResults([]);
  }, [onAddressSelect]);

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
    let step = 0;
    const map = mapRef.current.getMap();

    function animate() {
      step++;
      const dashArray = [2, 4]; // This creates a repeating pattern
      const lineOffset = -(step % (dashArray[0] + dashArray[1]));

      if (map.getLayer(lineLayer.id)) {
        map.setPaintProperty(lineLayer.id, 'line-dasharray', [2, 2]);
        map.setPaintProperty(lineLayer.id, 'line-translate', [0, lineOffset]);
      }

      animationFrameId = requestAnimationFrame(animate);
    }

    if (map.isStyleLoaded()) {
      animate();
    } else {
      map.once('load', animate);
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
       {userAddress && (
        <div className="absolute top-16 left-2 z-10 bg-black/50 text-white p-2 rounded-md max-w-sm text-sm">
          <span className="font-bold">Home:</span> {userAddress}
        </div>
      )}
      <Map
        ref={mapRef}
        mapboxAccessToken={apiKey}
        initialViewState={{
          longitude: center.lng,
          latitude: center.lat,
          zoom: 11,
        }}
        style={{ width: '100%', height: '100%' }}
        mapStyle="mapbox://styles/mapbox/dark-v11"
        key={`${center.lat}-${center.lng}`}
      >
        <GeocoderControl
            mapboxAccessToken={apiKey}
            position="top-right"
            onResult={(e) => handleSelectResult(e.result)}
            onResults={(e) => setGeocoderResults(e.features)}
            onClear={() => setGeocoderResults([])}
            onError={handleGeocodeError}
        />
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
        
        {geocoderResults.map((result, index) => (
          <Marker
            key={`geocoder-result-${index}`}
            longitude={result.center[0]}
            latitude={result.center[1]}
            onClick={(e) => {
              e.originalEvent.stopPropagation();
              handleSelectResult(result);
            }}
          >
            <Pin color="#808080" isHovered={true}>
              <MapPin className="h-5 w-5 text-white" />
            </Pin>
          </Marker>
        ))}

        {homeLocation && <HomeMarker homeLocation={homeLocation} />}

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
                <p className="text-sm mt-1">Demand: {selectedEntity.demand} MW</p>
              )}
            </div>
          </Popup>
        )}
        {reroutingGeoJSON && (
          <Source id="rerouting-source" type="geojson" data={reroutingGeoJSON}>
            <Layer {...lineLayer} />
          </Source>
        )}
      </Map>
    </div>
  );
};

// Custom hook to get map instance
function useMap() {
  const mapRef = useRef<MapRef | null>(null);

  // We need to use a state to re-render when the map is available
  // but we also need to keep the ref to the map instance
  const [map, setMap] = useState<MapRef | null>(null);

  // This is a hack to get the map instance from the Map component
  // because the ref is not available on the first render.
  // We pass the ref to the Map component and then we can use the ref
  // to get the map instance.
  useEffect(() => {
    if (mapRef.current) {
      setMap(mapRef.current);
    }
  }, []);

  // we return the ref so we can pass it to the Map component
  return mapRef;
}

    

    