import fs from 'fs'
import path from 'path'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    let color = (searchParams.get('color') || '#3b82f6').trim()

    // Normalize color: accept hex (#abc or abc or #aabbcc) or rgb(a...)
    const isRgb = /^rgb\(/i.test(color) || /^rgba\(/i.test(color)
    const isHex = /^#?[0-9a-fA-F]{3,6}$/.test(color)
    if (isRgb) {
      // keep as-is
    } else if (isHex) {
      if (!color.startsWith('#')) color = `#${color}`
    } else {
      color = '#3b82f6'
    }

    // Read logo file and embed as base64 to avoid external image issues
    const logoPath = path.join(process.cwd(), 'public', 'assets', 'logo.png')
    let dataUri = ''
    try {
      const buffer = fs.readFileSync(logoPath)
      const b64 = buffer.toString('base64')
      dataUri = `data:image/png;base64,${b64}`
    } catch (e) {
      // fallback: small transparent png
      dataUri = 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='
    }

    const strokeWidth = 3

    // Use no fill for inner rect so image fills to the border area
    // Position image to exactly fill the inner area (respect strokeWidth)
    const imgOffset = 4 + strokeWidth // outer rect x (4) + stroke
    const imgSize = 56 - strokeWidth * 2

    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <defs>
    <clipPath id="r"><rect x="${imgOffset}" y="${imgOffset}" width="${imgSize}" height="${imgSize}" rx="10" ry="10"/></clipPath>
  </defs>
  <rect x="0" y="0" width="64" height="64" rx="12" ry="12" fill="transparent" />
  <rect x="4" y="4" width="56" height="56" rx="12" ry="12" fill="none" stroke="${color}" stroke-width="${strokeWidth}"/>
  <g clip-path="url(#r)">
    <image href="${dataUri}" x="${imgOffset}" y="${imgOffset}" width="${imgSize}" height="${imgSize}" preserveAspectRatio="xMidYMid slice" />
  </g>
</svg>`

    return new Response(svg, {
      status: 200,
      headers: {
        'Content-Type': 'image/svg+xml',
        // cache short-term to avoid the browser removing the icon when switching tabs
        'Cache-Control': 'public, max-age=3600, s-maxage=3600'
      }
    })
  } catch (err) {
    return new Response('error', { status: 500 })
  }
}

// update v1.1
