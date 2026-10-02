import dotenv from 'dotenv'; dotenv.config({path: '.env.local'});
import { getPredictionMatchups } from './lib/analytics/predictionDeepDive';
import { getAllTeams } from './lib/teams';

async function run() {
  const team = getAllTeams().find(t => t.name === 'FUT');
  if (!team) { console.error('Team not found'); return; }
  const tags = team.players.map(p => p.TAG);
  const result = await getPredictionMatchups({playerTags: tags, mapName: 'Crystal Arcade', days: 30, decisiveOnly: true}, 16000027, 'with', 30);
  console.log(JSON.stringify(result, null, 2));
}
run();

// update v1.1
