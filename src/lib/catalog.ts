import dishRows from "../../data/dishes.json";
import restaurantRows from "../../data/restaurants.json";

export type Restaurant = {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
};

export type Dish = {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
};

export type Point = { lat: number; lng: number };

const MINUTES_PER_KM = 3;
const EARTH_RADIUS_KM = 6371;

export const restaurants = restaurantRows as Restaurant[];
export const dishes = dishRows as Dish[];
export const restaurantById = new Map(restaurants.map((r) => [r.id, r]));
export const dishById = new Map(dishes.map((d) => [d.id, d]));
export const menuByRestaurant = Map.groupBy(dishes, (d) => d.restaurant_id);
export const cities = [...new Set(restaurants.map((r) => r.city))].sort();

export function cityCentre(city: string): Point {
  const local = restaurants.filter((r) => r.city === city);
  const mean = (pick: (r: Restaurant) => number) =>
    local.reduce((sum, r) => sum + pick(r), 0) / local.length;
  return { lat: mean((r) => r.lat), lng: mean((r) => r.lng) };
}

export function distanceKm(a: Point, b: Point): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

export function travelMinutes(from: Point, to: Point): number {
  return Math.ceil(distanceKm(from, to) * MINUTES_PER_KM);
}
