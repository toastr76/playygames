import { Bird, Bot, Cat, Crown, Dog, Fish, Flame, Ghost, Rabbit, Rocket, Squirrel, Turtle } from 'lucide-react';

/* =====================================================================
   [1] KONFIG
   ===================================================================== */

const LIMITS = { minPlayers: 2, maxPlayers: 8, nameMax: 14 };

/* Die ersten vier Farben entsprechen den klassischen Spielfarben (Rot, Blau, Grün, Gelb). */
const PLAYER_COLORS = [
  { id: 'red',    name: 'Rot',     hex: '#FF5C6C' },
  { id: 'blue',   name: 'Blau',    hex: '#4EA8FF' },
  { id: 'green',  name: 'Grün',    hex: '#3DDC97' },
  { id: 'yellow', name: 'Gelb',    hex: '#FFD23F' },
  { id: 'purple', name: 'Violett', hex: '#B590FF' },
  { id: 'orange', name: 'Orange',  hex: '#FF9248' },
  { id: 'teal',   name: 'Türkis',  hex: '#2EC4D6' },
  { id: 'pink',   name: 'Rosa',    hex: '#FF7AC6' },
];

const AVATARS = [
  { id: 'cat',      name: 'Katze',    Icon: Cat },
  { id: 'dog',      name: 'Hund',     Icon: Dog },
  { id: 'rabbit',   name: 'Hase',     Icon: Rabbit },
  { id: 'fish',     name: 'Fisch',    Icon: Fish },
  { id: 'bird',     name: 'Vogel',    Icon: Bird },
  { id: 'squirrel', name: 'Eichhörnchen', Icon: Squirrel },
  { id: 'turtle',   name: 'Schildkröte', Icon: Turtle },
  { id: 'ghost',    name: 'Geist',    Icon: Ghost },
  { id: 'bot',      name: 'Roboter',  Icon: Bot },
  { id: 'rocket',   name: 'Rakete',   Icon: Rocket },
  { id: 'crown',    name: 'Krone',    Icon: Crown },
  { id: 'flame',    name: 'Flamme',   Icon: Flame },
];

const INK_ON_COLOR = '#10131F';

const colorById = (id) => PLAYER_COLORS.find((c) => c.id === id) || PLAYER_COLORS[0];

const avatarById = (id) => AVATARS.find((a) => a.id === id) || AVATARS[0];

export { LIMITS, PLAYER_COLORS, AVATARS, INK_ON_COLOR, colorById, avatarById };
