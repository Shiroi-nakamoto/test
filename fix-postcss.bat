@echo off
echo Correction de la configuration PostCSS...

REM 1. Supprimer le fichier .mjs s'il existe
if exist postcss.config.mjs del postcss.config.mjs

REM 2. Créer le fichier postcss.config.js en CommonJS
echo module.exports = {
echo   plugins: {
echo     tailwindcss: {},
echo     autoprefixer: {},
echo   },
echo } > postcss.config.js

echo Fichier postcss.config.js cree avec succes.

REM 3. Vérifier que tailwind.config.js existe
if not exist tailwind.config.js (
  echo Creation de tailwind.config.js...
  echo /** @type {import('tailwindcss').Config} */
  echo module.exports = {
  echo   darkMode: 'class',
  echo   content: [
  echo     './pages/**/*.{js,ts,jsx,tsx,mdx}',
  echo     './components/**/*.{js,ts,jsx,tsx,mdx}',
  echo     './app/**/*.{js,ts,jsx,tsx,mdx}',
  echo   ],
  echo   theme: {
  echo     extend: {},
  echo   },
  echo   plugins: [],
  echo } > tailwind.config.js
)

echo.
echo Redemarrez le serveur avec: npm run dev
pause

REM update v1.1
