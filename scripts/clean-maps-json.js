const fs = require('fs').promises
const path = require('path')

const inputPath = path.join(__dirname, '../data/maps.json')
const defaultOutputPath = path.join(__dirname, '../data/maps.cleaned.json')

function isBrawlerStatEntry(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  return (
    Object.prototype.hasOwnProperty.call(value, 'brawler') &&
    Object.prototype.hasOwnProperty.call(value, 'winRate') &&
    Object.prototype.hasOwnProperty.call(value, 'useRate') &&
    Object.prototype.hasOwnProperty.call(value, 'count')
  )
}

function prune(value) {
  if (Array.isArray(value)) {
    const next = []
    for (const item of value) {
      const pruned = prune(item)
      if (pruned !== undefined) next.push(pruned)
    }
    return next
  }

  if (value && typeof value === 'object') {
    if (isBrawlerStatEntry(value)) return undefined

    const out = {}
    for (const [k, v] of Object.entries(value)) {
      if (k === 'stats') continue
      const pruned = prune(v)
      if (pruned !== undefined) out[k] = pruned
    }
    return out
  }

  return value
}

async function main() {
  const inPlace = process.argv.includes('--in-place')
  const outPath = inPlace ? inputPath : defaultOutputPath

  const raw = await fs.readFile(inputPath, 'utf8')
  const json = JSON.parse(raw)

  const cleaned = prune(json)

  await fs.writeFile(outPath, JSON.stringify(cleaned, null, 2), 'utf8')
  process.stdout.write(`OK: ${outPath}\n`)
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})

// update v1.1
