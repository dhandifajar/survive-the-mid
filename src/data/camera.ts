export interface CameraConfig {
  pitchDeg: number;
  baseDistance: number;
  speedZoomFactor: number;
  followDamping: number;
  zoomDamping: number;
  aimShiftDistance: number;
  aimShiftDamping: number;
}

export const CAMERA_CONFIG: CameraConfig = {
  pitchDeg: 65,
  baseDistance: 24,
  speedZoomFactor: 3.2,
  followDamping: 10,
  zoomDamping: 5,
  aimShiftDistance: 2.2,
  aimShiftDamping: 6,
};
