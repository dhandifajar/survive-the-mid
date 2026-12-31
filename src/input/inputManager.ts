import type { VehicleCommand } from '../simulation/types';

export class InputManager {
  private readonly commands: VehicleCommand[];

  constructor(vehicleIds: readonly string[]) {
    this.commands = vehicleIds.map((vehicleId) => ({
      vehicleId,
      moveX: 0,
      moveZ: 0,
      aimX: 0,
      aimZ: -1,
      firing: false,
      boost: false,
      reload: false,
      autoMode: false,
    }));
  }

  public getCommands(): readonly VehicleCommand[] {
    return this.commands;
  }

  public dispose(): void {
    // Disiapkan untuk pelepasan listener keyboard/mouse/sentuh pada Tugas 0.2+
  }
}
