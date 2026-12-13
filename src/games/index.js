/* Registriert alle Spiele. Die Reihenfolge der Imports ist die Reihenfolge der Kacheln auf dem Startbildschirm.
   Muss vor dem ersten Render geladen sein: der Store stellt beim Start einen gespeicherten Spielstand über getGame() wieder her. */
import './uno/index.js';
import './maedn/index.js';
import './kniffel/index.js';
import './tictactoe/index.js';
import './connect4/index.js';
import './tickingbomb/index.js';
import './impostor/index.js';
import './battleship/index.js';

export { getGame, getGames } from './registry.js';
