import fs from "fs";
import path from "path";
import fetch from "node-fetch";
import { parse } from "csv-parse/sync";
import { fileURLToPath } from "url";

// ✅ Remplacer __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const inputPath = path.join(__dirname, "../data/sheet.json");
const csvUrl = "https://docs.google.com/spreadsheets/d/e/2PACX-1vS43IdXF-Cz6ytmi6qO04LyHASDuoGf5QNli9croxixkU9Bb0h-Y2RTCa6cPNwq4PweO5DCLawdGKbR/pub?output=csv";

async function fetchAndSave() {
    try {
        const res = await fetch(csvUrl);
        const text = await res.text();

        const records = parse(text, { columns: true, skip_empty_lines: true });

        fs.writeFileSync(inputPath, JSON.stringify(records, null, 2), "utf-8");
        console.log(`✅ Sheet sauvegardée en JSON à ${inputPath}`);
    } catch (err) {
        console.error("❌ Erreur :", err);
    }
}

fetchAndSave();

// update v1.1
