const fs = require('fs');
const fsp = require('fs').promises;
const path = require('path');
const https = require('https');
const mapsData = require('../data/maps.json');

// Dossier de destination
const imageDir = path.join(__dirname, '../public/maps');

async function ensureDirectory(dir) {
  try {
    await fsp.access(dir);
  } catch {
    await fsp.mkdir(dir, { recursive: true });
    console.log(`✅ Dossier créé: ${dir}`);
  }
}

async function downloadImage(url, filepath) {
  return new Promise((resolve, reject) => {
    https.get(url, (response) => {
      if (response.statusCode === 200) {
        const fileStream = fs.createWriteStream(filepath);
        response.pipe(fileStream);

        fileStream.on('finish', () => {
          fileStream.close();
          resolve();
        });

        fileStream.on('error', (err) => {
          fs.unlink(filepath, () => reject(err));
        });
      } else if (response.statusCode === 404) {
        console.log(`❌ Image non trouvée: ${url}`);
        resolve();
      } else {
        reject(new Error(`Échec du téléchargement: ${response.statusCode}`));
      }
    }).on('error', reject);
  });
}

async function downloadAllImages() {
  console.log('🗺️  Démarrage du téléchargement des maps...\n');

  await ensureDirectory(imageDir);

  // ✅ ADAPTATION AU FORMAT {"list": [...]}
  const items = mapsData.list;

  if (!Array.isArray(items)) {
    throw new Error('maps.json: "list" n’est pas un tableau');
  }

  console.log(`📊 ${items.length} maps à télécharger`);

  const downloaded = [];
  const failed = [];

  for (const map of items) {
    if (!map.id) continue;

    const filename = `${map.id}.png`;

    // soit on reconstruit l’URL
    // const imageUrl = `https://cdn.brawlify.com/maps/regular/${map.id}.png`;

    // soit on utilise celle du JSON (plus sûr)
    const imageUrl = map.imageUrl;

    const filepath = path.join(imageDir, filename);

    try {
      console.log(`⬇️  Téléchargement: ${map.name} (ID: ${map.id})`);
      await downloadImage(imageUrl, filepath);
      downloaded.push({ id: map.id, name: map.name });
      console.log(`   ✅ ${map.name} téléchargée`);
    } catch (error) {
      console.log(`   ❌ Erreur pour ${map.name}: ${error.message}`);
      failed.push({ id: map.id, name: map.name });
    }

    await new Promise(resolve => setTimeout(resolve, 100));
  }

  const index = {
    downloaded,
    total: items.length,
    generatedAt: new Date().toISOString()
  };

  await fsp.writeFile(
    path.join(imageDir, '_index.json'),
    JSON.stringify(index, null, 2)
  );

  console.log('\n🎉 Téléchargement terminé !');
  console.log(`📁 Images disponibles dans: ${imageDir}`);
}

// Exécution
downloadAllImages().catch(console.error);

// update v1.1
