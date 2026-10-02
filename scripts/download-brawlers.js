const fs = require('fs');              // pour createWriteStream
const fsp = require('fs').promises;    // pour access, mkdir, writeFile
const path = require('path');
const https = require('https');
const brawlers = require('../data/brawlers.json');

// Créer les dossiers s'ils n'existent pas
const imageDir = path.join(__dirname, '../public/brawlers');
const compressedDir = path.join(__dirname, '../public/brawlers/compressed');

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
  console.log('🎮 Démarrage du téléchargement des images Brawl Stars...\n');

  await ensureDirectory(imageDir);
  await ensureDirectory(compressedDir);

  const items = brawlers.items;
  console.log(`📊 ${items.length} brawlers à télécharger`);

  const downloaded = [];
  const failed = [];

  for (const brawler of items) {
    const filename = `${brawler.id}.png`;
    const imageUrl = `https://cdn.brawlify.com/brawlers/borderless/${brawler.id}.png`;
    const filepath = path.join(imageDir, filename);

    try {
      console.log(`⬇️  Téléchargement: ${brawler.name} (ID: ${brawler.id})`);
      await downloadImage(imageUrl, filepath);
      downloaded.push({ name: brawler.name, id: brawler.id });
      console.log(`   ✅ ${brawler.name} téléchargé`);
    } catch (error) {
      console.log(`   ❌ Erreur pour ${brawler.name}: ${error.message}`);
      failed.push({ name: brawler.name, id: brawler.id });
    }

    // Pause pour ne pas surcharger le CDN
    await new Promise(resolve => setTimeout(resolve, 100));
  }

  console.log('\n📋 RAPPORT DE TÉLÉCHARGEMENT');
  console.log('='.repeat(40));
  console.log(`✅ ${downloaded.length} images téléchargées`);
  console.log(`❌ ${failed.length} échecs`);

  if (failed.length > 0) {
    console.log('\n📛 Échecs:');
    failed.forEach(item =>
      console.log(`   - ${item.name} (ID: ${item.id})`)
    );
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
