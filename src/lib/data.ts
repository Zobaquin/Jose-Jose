import type { Farm, Battery, PriorityLocation } from "./types";

export const initialFarms: Farm[] = [
  {
    id: "farm-1",
    name: "Alpha Wind Farm",
    location: { lat: 37.7749, lng: -122.4194 },
    capacity: 100,
    status: "online",
  },
  {
    id: "farm-2",
    name: "Beta Solar Fields",
    location: { lat: 37.76, lng: -122.45 },
    capacity: 80,
    status: "online",
  },
  {
    id: "farm-3",
    name: "Gamma Geothermal",
    location: { lat: 37.79, lng: -122.43 },
    capacity: 120,
    status: "maintenance",
  },
];

export const initialBatteries: Battery[] = [
  {
    id: "battery-1",
    name: "Main Substation Battery",
    location: { lat: 37.775, lng: -122.425 },
    level: 85,
    status: "idle",
    farmId: "farm-1",
  },
  {
    id: "battery-2",
    name: "Downtown Reserve",
    location: { lat: 37.785, lng: -122.41 },
    level: 95,
    status: "idle",
    farmId: "farm-2",
  },
   {
    id: "battery-3",
    name: "Western Grid Storage",
    location: { lat: 37.78, lng: -122.47 },
    level: 70,
    status: "offline",
    farmId: "farm-3",
  },
];

export const initialPriorityLocations: PriorityLocation[] = [
  {
    id: "loc-1",
    name: "General Hospital",
    location: { lat: 37.765, lng: -122.435 },
    demand: 50,
  },
  {
    id: "loc-2",
    name: "Civic Center",
    location: { lat: 37.779, lng: -122.419 },
    demand: 30,
  },
  {
    id: "loc-3",
    name: "Primary School District",
    location: { lat: 37.78, lng: -122.46 },
    demand: 20,
  },
];
