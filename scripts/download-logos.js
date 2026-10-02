import axios from "axios";
import { load } from "cheerio";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

// -----------------------------
// Fix __dirname pour ESM
// -----------------------------
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// -----------------------------
// URLs
// -----------------------------
const BASE_URL = "https://liquipedia.net";
const TEAMS_URL = "https://liquipedia.net/brawlstars/Portal:Teams";

// -----------------------------
// Dossier de sortie
// -----------------------------
const outputDir = path.join(__dirname, "../public/team");
if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

// -----------------------------
// Utilitaire fetch HTML
// -----------------------------
async function fetchHTML(url) {
    const { data } = await axios.get(url, {
        headers: { "User-Agent": "bsanalysis-bot" }
    });
    return load(data);
}

// -----------------------------
// Récupère uniquement les liens des équipes réelles
// -----------------------------
async function getTeamLinks() {
    const $ = await fetchHTML(TEAMS_URL);
    const links = [];

    // Sélectionne uniquement les liens des images dans les infobox ou tables
    $("a.image").each((_, el) => {
        const href = $(el).attr("href");
        if (!href) return;
        if (!href.startsWith("/brawlstars/")) return;

        // Ignore les pages spéciales et aides
        if (href.includes("Special:") || href.includes("Help:") || href.includes("Category:") || href.includes("Portal")) return;

        links.push(BASE_URL + href);
    });

    return [...new Set(links)]; // déduplique
}

// -----------------------------
// Télécharge le logo d’une équipe
// -----------------------------
async function downloadTeamLogo(teamUrl) {
    try {
        const $ = await fetchHTML(teamUrl);

        // Récupère la première image dans l'infobox
        const img = $(".infobox-image img").first();
        const src = img.attr("src");

        if (!src) {
            console.log(`⚠️ Pas de logo trouvé pour ${teamUrl}`);
            return;
        }

        const imgUrl = src.startsWith("http") ? src : BASE_URL + src;
        const teamName = teamUrl
            .split("/")
            .pop()
            .toLowerCase()
            .replace(/_/g, "-");

        const ext = path.extname(imgUrl).split("?")[0] || ".png";
        const outputPath = path.join(outputDir, `${teamName}${ext}`);

        // Ne pas remplacer si le fichier existe déjà
        if (fs.existsSync(outputPath)) {
            console.log(`⚠️ ${teamName} déjà existant, skip`);
            return;
        }

        const res = await axios.get(imgUrl, { responseType: "arraybuffer" });
        fs.writeFileSync(outputPath, res.data);

        console.log(`✅ ${teamName} téléchargé`);
    } catch (err) {
        console.error(`❌ Erreur pour ${teamUrl}: ${err.message}`);
    }
}

// -----------------------------
// Fonction principale
// -----------------------------
async function downloadLogos() {
    const teamLinks = await getTeamLinks();
    console.log(`🔍 ${teamLinks.length} équipes trouvées`);

    for (const link of teamLinks) {
        await downloadTeamLogo(link);
    }

    console.log("🔥 Tous les logos ont été téléchargés !");
}

// -----------------------------
// Lancement
// -----------------------------
downloadLogos();

// update v1.1
