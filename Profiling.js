
import { AnalyzedPlayer, Player } from "./Cardinal/player.js"
import { PlayerRegistry } from "./Cardinal/server.js"
import { randInt } from "./Cardinal/util.js"

let example = new Player({username:"cum"})
let sanz = new AnalyzedPlayer(example)

let exmapleMob = {
  internalId: 'MYTHICMOBS:example',
  health: 1000,
  attack: 20
}
