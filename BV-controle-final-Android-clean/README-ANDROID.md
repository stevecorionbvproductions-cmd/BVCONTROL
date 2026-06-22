# BV contrôle final — projet Android reconstruit

Cette version a été reconstruite sur une base propre. Elle ne contient **aucune fonction Scan**.

## Fonctions incluses

- caméra Photo intégrée avec prises successives sans validation intermédiaire ;
- zoom à une main avec curseur, boutons +/−, pincement et double appui ;
- import de plusieurs images depuis la galerie ;
- document sans limite logicielle fixe de pages ;
- écran Home avec tous les fichiers conservés localement ;
- création d’un nouveau fichier depuis le bouton fixe du bas ;
- ouverture des miniatures en plein écran ;
- zoom et déplacement dans la visionneuse ;
- double appui ou bouton Recadrer ;
- quatre poignées de recadrage ;
- choix entre :
  - **Remplacer l’image actuelle** ;
  - **Ajouter après l’image actuelle** ;
- suppression individuelle avec confirmation ;
- création d’un PDF unique ;
- enregistrement et partage natifs Android ;
- conservation des dossiers dans IndexedDB sur le téléphone.

## Architecture

- `src/main.js` : navigation et orchestration ;
- `src/camera.js` : caméra, prises successives et zoom ;
- `src/viewer.js` : plein écran, zoom et recadrage ;
- `src/image.js` : décodage et traitement des images ;
- `src/pdf.js` : génération locale du PDF ;
- `src/db.js` : stockage local des dossiers ;
- `src/native.js` : enregistrement et partage Android ;
- `src/state.js` : état de l’application ;
- `src/utils.js` : fonctions communes ;
- `www/` : interface compilée et ressources ;
- `android/` : projet Android Capacitor.

## Prérequis de compilation

- Node.js 20 ou plus récent ;
- OpenJDK 21 ;
- Android SDK avec la plateforme et les Build Tools demandés par Gradle ;
- un ordinateur Linux, Windows ou macOS.

## Vérifier le projet

```bash
npm install
npm run verify
```

## Générer l’APK de test

```bash
npm install
npm run apk:debug
```

APK obtenu :

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

## Générer une clé de signature

```bash
keytool -genkeypair -v \
  -keystore bv-controle-final-release.jks \
  -alias bv-controle-final \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000
```

Conservez cette clé et son mot de passe. Toutes les futures mises à jour devront utiliser la même clé.

## APK Release

Ajoutez la configuration `signingConfigs` dans `android/app/build.gradle`, puis lancez :

```bash
npm run apk:release
```

APK attendu :

```text
android/app/build/outputs/apk/release/app-release.apk
```

## Installation sur Android

1. Transférer `app-debug.apk` ou `app-release.apk` sur le téléphone.
2. Ouvrir le fichier avec l’application Fichiers.
3. Autoriser temporairement l’installation depuis cette source.
4. Appuyer sur **Installer**.
5. Autoriser la caméra lors de la première utilisation.

## Confidentialité

Les photos et les dossiers restent dans le stockage local de l’application. Aucun document n’est envoyé vers un serveur.

## Dépendances principales

- Capacitor Core / Android — licence MIT ;
- Capacitor Filesystem — licence MIT ;
- Capacitor Share — licence MIT ;
- esbuild — licence MIT.
