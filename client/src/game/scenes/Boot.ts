import Phaser from "phaser";
import { buildManorTexture } from "../world/tilemap";
import { clearRegisteredTextureCache } from "../sprites/SpriteFactory";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("boot");
  }

  create(): void {
    clearRegisteredTextureCache();
    buildManorTexture(this, "manor_base");
    this.scene.start("manor");
  }
}
