import { NextResponse } from 'next/server';
import { getPredictionMatchups } from '@/lib/analytics/predictionDeepDive';
import { fetchRawTeamRows } from '@/lib/analytics/teamDeepDive';
import { getAllTeams } from '@/lib/teams';

export async function GET() {
  const teams = getAllTeams();
  const team = teams.find(t => t.name === "FUT");
  if (!team) return NextResponse.json({ error: "FUT not found" });

  const tags = team.players.map(p => p.TAG).filter(t => t && t.trim() !== "");
  
  // 30 days from now
  const days = 30;

  try {
    const rows = await fetchRawTeamRows({
      playerTags: tags,
      mapName: "Crystal Arcade",
      days: days,
      decisiveOnly: true
    });

    const result = await getPredictionMatchups(
      {
        playerTags: tags,
        mapName: "Crystal Arcade",
        days: days,
        decisiveOnly: true
      },
      16000027, // 8-BIT
      "with",
      30
    );

    return NextResponse.json({
      success: true,
      teamName: team.name,
      tags,
      rawRows: rows.length,
      firstRowPicks: rows.length > 0 ? {
        team1_player1_brawler: rows[0].team1_player1_brawler,
        team1_player1_brawler_id: rows[0].team1_player1_brawler_id
      } : null,
      totalGames: result.totalGames,
      brawlerStatsLength: result.brawlerStats.length,
      brawlerStats: result.brawlerStats.slice(0, 5)
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message, stack: error.stack });
  }
}

// update v1.1
