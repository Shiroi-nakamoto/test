/**
 * Script de synchronisation des noms d'équipes dans Supabase (DATABS).
 * 
 * Usage:
 *   node scripts/update-team-names.js "Ace Xero"   -> Met à jour uniquement cette équipe
 *   node scripts/update-team-names.js --all         -> Met à jour toutes les équipes de sheet.json
 *   node scripts/update-team-names.js              -> Met à jour l'équipe spécifiée ou Ace Xero par défaut
 */

const { createClient } = require('@supabase/supabase-js');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env.local') });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_TOKEN || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("❌ Erreur : Variables d'environnement Supabase introuvables dans .env.local");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);
const sheet = require('../data/sheet.json');

async function updateTeamInDatabase(teamName, players) {
  const tags = players
    .map(p => (p.TAG || '').toUpperCase().replace('#', '').trim())
    .filter(Boolean);

  if (tags.length < 2) {
    console.log(`⚠️ Équipe "${teamName}" ignorée (moins de 2 tags).`);
    return { t1: 0, t2: 0 };
  }

  console.log(`\n🔄 Mise à jour de l'équipe : "${teamName}" (${tags.length} joueurs : ${tags.join(', ')})`);

  // Paires de tags pour le seuil minimum de 2 joueurs dans la même équipe
  const pairs = [];
  for (let i = 0; i < tags.length; i++) {
    for (let j = i + 1; j < tags.length; j++) {
      pairs.push([tags[i], tags[j]]);
    }
  }

  let totalUpdatedT1 = 0;
  let totalUpdatedT2 = 0;

  for (const [tagA, tagB] of pairs) {
    // Condition Team 1
    const orCondT1 = [
      `and(team1_player1_tag.eq.${tagA},team1_player2_tag.eq.${tagB})`,
      `and(team1_player1_tag.eq.${tagB},team1_player2_tag.eq.${tagA})`,
      `and(team1_player1_tag.eq.${tagA},team1_player3_tag.eq.${tagB})`,
      `and(team1_player1_tag.eq.${tagB},team1_player3_tag.eq.${tagA})`,
      `and(team1_player2_tag.eq.${tagA},team1_player3_tag.eq.${tagB})`,
      `and(team1_player2_tag.eq.${tagB},team1_player3_tag.eq.${tagA})`,
    ].join(',');

    const { data: d1, error: e1 } = await supabase
      .from('DATABS')
      .update({ team1_name: teamName })
      .or(orCondT1)
      .neq('team1_name', teamName)
      .select('match_hash');

    if (e1) {
      console.error(`  ❌ Erreur team1 (${tagA}+${tagB}):`, e1.message);
    } else if (d1 && d1.length > 0) {
      totalUpdatedT1 += d1.length;
    }

    // Condition Team 2
    const orCondT2 = [
      `and(team2_player1_tag.eq.${tagA},team2_player2_tag.eq.${tagB})`,
      `and(team2_player1_tag.eq.${tagB},team2_player2_tag.eq.${tagA})`,
      `and(team2_player1_tag.eq.${tagA},team2_player3_tag.eq.${tagB})`,
      `and(team2_player1_tag.eq.${tagB},team2_player3_tag.eq.${tagA})`,
      `and(team2_player2_tag.eq.${tagA},team2_player3_tag.eq.${tagB})`,
      `and(team2_player2_tag.eq.${tagB},team2_player3_tag.eq.${tagA})`,
    ].join(',');

    const { data: d2, error: e2 } = await supabase
      .from('DATABS')
      .update({ team2_name: teamName })
      .or(orCondT2)
      .neq('team2_name', teamName)
      .select('match_hash');

    if (e2) {
      console.error(`  ❌ Erreur team2 (${tagA}+${tagB}):`, e2.message);
    } else if (d2 && d2.length > 0) {
      totalUpdatedT2 += d2.length;
    }
  }

  console.log(`  ✅ "${teamName}" : ${totalUpdatedT1} matchs mis à jour en team1_name, ${totalUpdatedT2} matchs en team2_name.`);
  return { t1: totalUpdatedT1, t2: totalUpdatedT2 };
}

async function main() {
  const arg = process.argv[2];

  // Grouper les joueurs par équipe
  const teamMap = new Map();
  sheet.forEach(p => {
    if (!p.TEAM || p.TEAM === '//' || p.TEAM === 'n/a' || p.TEAM.trim() === '') return;
    const name = p.TEAM.trim();
    if (!teamMap.has(name)) teamMap.set(name, []);
    teamMap.get(name).push(p);
  });

  if (arg === '--all') {
    console.log(`🚀 Mise à jour de toutes les équipes (${teamMap.size} équipes trouvées)...`);
    let grandT1 = 0;
    let grandT2 = 0;
    for (const [name, players] of teamMap.entries()) {
      const res = await updateTeamInDatabase(name, players);
      grandT1 += res.t1;
      grandT2 += res.t2;
    }
    console.log(`\n🎉 Terminé ! Total global : ${grandT1} team1 + ${grandT2} team2 mis à jour.`);
  } else {
    const targetTeam = arg || "Ace Xero";
    const players = teamMap.get(targetTeam);
    if (!players) {
      console.error(`❌ Équipe "${targetTeam}" introuvable dans sheet.json`);
      console.log("Équipes disponibles :", Array.from(teamMap.keys()).sort().slice(0, 20).join(', '), "...");
      process.exit(1);
    }
    await updateTeamInDatabase(targetTeam, players);
    console.log(`\n🎉 Synchronisation de "${targetTeam}" terminée avec succès.`);
  }
}

main().catch(err => {
  console.error("❌ Erreur inattendue :", err);
  process.exit(1);
});
