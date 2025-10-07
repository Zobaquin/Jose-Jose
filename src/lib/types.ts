export interface Location {
  lat: number;
  lng: number;
}

export type FarmStatus = "online" | "offline" | "maintenance";
export type BatteryStatus = "charging" | "discharging" | "idle" | "offline";

export interface Farm {
  id: string;
  name: string;
  location: Location;
  capacity: number; // in MW
  status: FarmStatus;
}

export interface Battery {
  id: string;
  name: string;
  location: Location;
  level: number; // percentage
  status: BatteryStatus;
  farmId: string;
}

export interface PriorityLocation {
  id:string;
  name: string;
  location: Location;
  demand: number; // in MW
  batteryId: string;
  powerLevel: number; // percentage
}

export interface UserProfile {
  id: string;
  email: string;
  address?: string;
  homeLocation?: Location;
}
