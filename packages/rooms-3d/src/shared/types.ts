import type { ComponentType, ReactElement } from 'react';
import type { Side } from '../types';

export type RoomDetail = 'low' | 'high';

export type RoomPlacement = Readonly<{
  locusId: string;
  size: Readonly<{ width: number; depth: number; height: number }>;
  wallThickness: number;
  exteriorSides: readonly Side[];
  openSides: readonly Side[];
  doorways: readonly Readonly<{
    side: Side;
    offset: number;
    width: number;
    height: number;
    toRoomId: string | null;
  }>[];
  windows: readonly Readonly<{
    side: Side;
    offset: number;
    width: number;
    height: number;
    sill: number;
  }>[];
}>;

export type RoomSurfaces = Readonly<{
  floor: 'stone' | 'plank' | 'tile' | 'carpet' | 'board';
  wall: string;
  wainscot?: string;
  ceiling: string;
  grain?: 'x' | 'z';
}>;

export type KitLight = Readonly<{
  position: readonly [number, number, number];
  color: string;
  intensity: number;
  distance: number;
}>;

export type RoomKitProps = {
  room: RoomPlacement;
  locus: Readonly<{ color: string }>;
  detail: RoomDetail;
  immersive: boolean;
};

export type RoomKit = (props: RoomKitProps) => ReactElement | null;

export type RoomKitModule = Readonly<{
  surfaces: RoomSurfaces;
  Kit: RoomKit;
  lights?: (room: RoomPlacement) => KitLight[];
}>;

export type AnchorProps = Readonly<{
  color: string;
  active: boolean;
  detail: 'low' | 'high';
}>;

/** A hand-built room and how the scene camera frames it. */
export type AuthoredRoomSpec = Readonly<{
  component: ComponentType<{ color: string; placement: RoomPlacement; active?: boolean }>;
  camera: [number, number, number];
  minDistance: number;
  maxDistance: number;
  azimuthLimit: number;
}>;
