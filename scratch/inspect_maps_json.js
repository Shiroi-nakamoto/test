const fs = require('fs')
const path = require('path')

const mapsPath = path.join(__dirname, '../data/maps.json')
const raw = fs.readFileSync(mapsPath, 'utf8')
const data = JSON.parse(raw)

console.log('Total maps in maps.json:', data.list.length)

const competitiveModes = ['BOUNTY', 'GEM-GRAB', 'HEIST', 'BRAWL-BALL', 'HOT-ZONE', 'KNOCKOUT']
const activeMaps = data.list.filter(m => !m.disabled && competitiveModes.includes(m.gameMode.name.toUpperCase()))
console.log('Active competitive maps count:', activeMaps.length)
console.log('Sample active maps:', activeMaps.slice(0, 15).map(m => ({ id: m.id, name: m.name, mode: m.gameMode.name })))

const modes = new Set(activeMaps.map(m => m.gameMode.name))
console.log('Active game modes:', Array.from(modes))

// update v1.1
