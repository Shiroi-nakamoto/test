@echo off
echo 🔍 Diagnostic des routes Next.js
echo ================================

echo.
echo 📁 Structure du projet:
if exist "app\brawlers\analytics\page.tsx" (
  echo ✅ app\brawlers\analytics\page.tsx existe
) else (
  echo ❌ app\brawlers\analytics\page.tsx MANQUANT
  echo    Création du fichier...
  mkdir app\brawlers\analytics 2>nul
  echo export default function BrawlerAnalyticsPage() {^
  echo   return (^
  echo     ^<div className="p-8"^>^
  echo       ^<h1 className="text-3xl font-bold text-white"^>Brawler Analytics^</h1^>^
  echo       ^<p className="text-green-400 mt-2"^>✅ Page accessible !^</p^>^
  echo     ^</div^>^
  echo   )^
  echo } > app\brawlers\analytics\page.tsx
  echo ✅ Fichier créé
)

echo.
echo 📄 Toutes les pages trouvées:
dir /s /b app\page.tsx
dir /s /b app\*\page.tsx
dir /s /b app\*\*\page.tsx

echo.
echo 🚀 Prochaine étape:
echo   1. Arrêter le serveur (Ctrl+C)
echo   2. Nettoyer le cache: rmdir /s /q .next
echo   3. Redémarrer: npm run dev
echo   4. Visiter: http://localhost:3000/brawlers/analytics

pause

REM update v1.1
