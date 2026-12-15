import bigOCity from '../data/big-o-city.json' with { type: 'json' };
import type { Palace } from '../types';

// Only the city's own world, so a page that draws the city does not load the other four.
export const BIG_O_CITY: Palace = bigOCity as unknown as Palace;
