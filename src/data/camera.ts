export type CameraMode = 'fixed' | 'follow';

export interface CameraPreset {
  mode: CameraMode;
  label: string;
  pitchDeg: number;
  baseDistance: number;
  speedZoomFactor: number;
  lookAhead: number;
  followDamping: number;
  zoomDamping: number;
  yawDamping: number;
  pitchDamping: number;
}

export const CAMERA_PRESETS: Record<CameraMode, CameraPreset> = {
  fixed: {
    mode: 'fixed',
    label: 'Tetap 65°',
    pitchDeg: 65,
    baseDistance: 24,
    speedZoomFactor: 3.2,
    lookAhead: 0,
    followDamping: 10,
    zoomDamping: 5,
    yawDamping: 7,
    pitchDamping: 7,
  },
  follow: {
    mode: 'follow',
    label: 'Ikut 45°',
    pitchDeg: 45,
    baseDistance: 22,
    speedZoomFactor: 3.6,
    lookAhead: 3.2,
    followDamping: 12,
    zoomDamping: 5,
    yawDamping: 5.5,
    pitchDamping: 7,
  },
};
