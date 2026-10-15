import fs from "fs";
import path from "path";
import { parse } from "csv-parse/sync";
import { fileURLToPath } from "url";

// ✅ Remplacer __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const inputPath = path.join(__dirname, "../data/sheet.json");
const csvUrl = "https://docs.google.com/spreadsheets/d/e/2PACX-1vS43IdXF-Cz6ytmi6qO04LyHASDuoGf5QNli9croxixkU9Bb0h-Y2RTCa6cPNwq4PweO5DCLawdGKbR/pub?output=csv";

function cleanTag(tag) {
    return (tag || "").replace(/^#/, "").trim().toUpperCase();
}

function sanitizeRecord(row) {
    return {
        NAME: (row.NAME || "").trim(),
        TAG: cleanTag(row.TAG),
        TIER: (row.TIER || "").trim(),
        REGION: (row.REGION || "").trim(),
        TEAM: (row.TEAM || "").trim()
    };
}

async function fetchAndSave() {
    try {
        const fetchFn = globalThis.fetch || (await import("node-fetch")).default;
        const res = await fetchFn(csvUrl);
        const text = await res.text();

        const rawRecords = parse(text, { columns: true, skip_empty_lines: true });
        const newRecords = rawRecords.map(sanitizeRecord);

        // Charger les données existantes pour le merge cumulatif
        let existingRecords = [];
        if (fs.existsSync(inputPath)) {
            try {
                existingRecords = JSON.parse(fs.readFileSync(inputPath, "utf-8")).map(sanitizeRecord);
            } catch (readErr) {
                console.warn("⚠️ Impossible de lire les données existantes pour le merge :", readErr);
            }
        }

        // Ensemble des nouveaux tags
        const newTagSet = new Set(newRecords.map(r => r.TAG).filter(Boolean));

        // Conserver les anciens enregistrements dont le tag n'est pas dans le nouveau sheet
        const preservedRecords = existingRecords.filter(r => r.TAG && !newTagSet.has(r.TAG));

        const finalRecords = [...newRecords, ...preservedRecords];

        fs.writeFileSync(inputPath, JSON.stringify(finalRecords, null, 2), "utf-8");
        console.log(`✅ Sheet sauvegardée en JSON à ${inputPath}`);
        console.log(`📊 Total: ${finalRecords.length} entrées (${newRecords.length} depuis le sheet en ligne, ${preservedRecords.length} tags anciens préservés).`);
    } catch (err) {
        console.error("❌ Erreur :", err);
    }
}

fetchAndSave();
