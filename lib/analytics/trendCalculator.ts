export function calculateTrend(
  currentWinRate: number,
  previousWinRate: number
): {
  trend: 'up' | 'down' | 'stable'
  change: number
} {
  const change = currentWinRate - previousWinRate
  const absChange = Math.abs(change)
  
  if (absChange < 0.5) {
    return { trend: 'stable', change: 0 }
  }
  
  return {
    trend: change > 0 ? 'up' : 'down',
    change: parseFloat(change.toFixed(1))
  }
}

export function calculateMovingAverage(data: number[], windowSize: number = 7): number[] {
  const result: number[] = []
  
  for (let i = 0; i < data.length; i++) {
    const start = Math.max(0, i - windowSize + 1)
    const slice = data.slice(start, i + 1)
    const avg = slice.reduce((a, b) => a + b, 0) / slice.length
    result.push(parseFloat(avg.toFixed(2)))
  }
  
  return result
}

export function calculateConfidenceInterval(
  wins: number,
  games: number,
  confidenceLevel: number = 0.95
): { lower: number; upper: number } {
  if (games === 0) return { lower: 0, upper: 0 }
  
  const p = wins / games
  const z = 1.96 // Pour 95% confidence
  const margin = z * Math.sqrt((p * (1 - p)) / games)
  
  return {
    lower: Math.max(0, (p - margin) * 100),
    upper: Math.min(100, (p + margin) * 100)
  }
}

// update v1.1
