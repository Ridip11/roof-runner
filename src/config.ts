/** Tunable gameplay numbers. World units are roughly metres. */
export const CONFIG = {
  /** Distance between lane centres in world units (used by the renderer). */
  laneWidth: 2.2,
  /** New rows of obstacles appear at this distance ahead of the player. */
  spawnDistance: 90,
  /** Objects behind this z are removed. */
  despawnZ: -6,
  /** The first row appears here, giving the player a moment to get going. */
  firstRowZ: 45,

  startSpeed: 14,
  maxSpeed: 34,
  /** Speed gained per second of play. */
  acceleration: 0.22,

  gravity: 40,
  jumpVelocity: 13.5,
  slideDuration: 0.7,
  /** How fast the player moves sideways, in lanes per second. */
  laneSwitchSpeed: 9,

  /** Player height when standing and when sliding. */
  standHeight: 1.6,
  slideHeight: 0.7,
  /** Player's footprint along the track. */
  playerDepth: 0.6,

  pointsPerCell: 10,
} as const;
