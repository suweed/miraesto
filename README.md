<a name="readme-top"></a>

[![Contributors][contributors-shield]][contributors-url]
[![Forks][forks-shield]][forks-url]
[![Stargazers][stars-shield]][stars-url]
[![Issues][issues-shield]][issues-url]
[![MIT License][license-shield]][license-url]
[![LinkedIn][linkedin-shield]][linkedin-url]

<!-- PROJECT LOGO -->
<br />
<div align="center">
    <a href="https://github.com/suweed/miraesto">
        <img src="mobile/assets/icon.png" alt="Logo" width="80" height="80">
    </a>
    <h3 align="center">MiraEsto</h3>
    <p align="center">
        Aplicación móvil para guardar, organizar y compartir videos y enlaces de cualquier red social con amigos, con reproducción embebida, reacciones propias y burbujas flotantes nativas
        <br />
        <a href="https://github.com/suweed/miraesto"><strong>Explore the docs »</strong></a>
        <br />
        <br />
        <a href="https://github.com/suweed/miraesto">View Demo</a>
        ·
        <a href="https://github.com/suweed/miraesto/issues">Report Bug</a>
        ·
        <a href="https://github.com/suweed/miraesto/issues">Request Feature</a>
    </p>
</div>

<!-- TABLE OF CONTENTS -->
<details>
  <summary>Table of Contents</summary>
  <ol>
    <li>
      <a href="#about-the-project">About The Project</a>
      <ul>
        <li><a href="#built-with">Built With</a></li>
        <li><a href="#services-and-data-sources">Services & Data Sources</a></li>
      </ul>
    </li>
    <li>
      <a href="#getting-started">Getting Started</a>
      <ul>
        <li><a href="#prerequisites">Prerequisites</a></li>
        <li><a href="#installation">Installation</a></li>
      </ul>
    </li>
    <li><a href="#android-build-and-push-notifications">Android Build & Push Notifications</a></li>
    <li><a href="#security-notes">Security Notes</a></li>
    <li><a href="#license">License</a></li>
    <li><a href="#contact">Contact</a></li>
  </ol>
</details>

<!-- ABOUT THE PROJECT -->
## About The Project

![Screen Shot][product-screenshot]

Aplicación móvil integral (React Native + Expo) respaldada por una API REST (Node.js + Express + PostgreSQL) para guardar y compartir enlaces de **YouTube, Facebook, Instagram, TikTok, X, Reddit** y sitios con soporte **oEmbed / OpenGraph**. Permite organizar enlaces en listas personales o compartidas con amigos, reproducir contenido directamente en el feed con pausa automática al hacer scroll, reaccionar con un set propio de íconos (`sparkle_eye`, estrella, corazón y fuego), recibir notificaciones push nativas (FCM) con burbujas flotantes sobre otras apps y personalizar el tema (**Esmeralda, Rubí, Cobalto**) y modo (**Claro / Oscuro**) por usuario.

<p align="right">(<a href="#readme-top">volver al principio</a>)</p>

### Built With

* [![React Native][ReactNative]][ReactNative-url]
* [![Expo][Expo]][Expo-url]
* [![Kotlin][Kotlin]][Kotlin-url]
* [![Node][Node]][Node-url]
* [![Express][Express]][Express-url]
* [![Postgresql][Postgresql]][Postgresql-url]
* [![Firebase][Firebase]][Firebase-url]
* [![Vercel][Vercel]][Vercel-url]

<p align="right">(<a href="#readme-top">volver al principio</a>)</p>

### Services and Data Sources

* **[Expo Push API](https://docs.expo.dev/push-notifications/overview/)**: Servicio utilizado para enviar notificaciones push nativas a los dispositivos registrados desde el backend.
* **[Firebase Cloud Messaging (FCM V1)](https://firebase.google.com/docs/cloud-messaging)**: Infraestructura de mensajería para entregar notificaciones en Android (incluso con la app cerrada) y disparar las burbujas flotantes nativas (`PushBubbleReceiver`).
* **[oEmbed / OpenGraph](https://oembed.com/)**: Autodescubrimiento de metadatos y reproductores oficiales para YouTube, TikTok, Instagram, X (`api.fxtwitter.com`), Reddit (`s.microlink.io`), Facebook y sitios externos.
* **Módulo Nativo `miraesto-share` (Kotlin)**: Integración Android propia que habilita el menú *Compartir con → MiraEsto*, persistencia local, burbujas flotantes arrastrables (`SYSTEM_ALERT_WINDOW`) y reproductor emergente (`BubblePopupActivity`).

<p align="right">(<a href="#readme-top">volver al principio</a>)</p>

<!-- GETTING STARTED -->
## Getting Started

Monorepo compuesto por:
- `mobile/`: Aplicación móvil en React Native + Expo SDK 58 (JavaScript + módulo nativo Android en Kotlin).
- `backend/`: API REST en Node.js (ESM) + Express + PostgreSQL.

### Prerequisites

* node (v20 o v22 recomendado)
  - https://nodejs.org/es
* npm
  - https://www.npmjs.com/
* postgresql (local o en la nube con Neon / Supabase / Railway)
  - https://www.postgresql.org/
* Expo / EAS CLI (opcional, para compilar el APK Android)
  - https://docs.expo.dev/build/introduction/

### Installation

1. Clone the repo
   ```bash
   git clone git@github.com:suweed/miraesto.git
   ```
2. Install NPM packages (`backend` y `mobile`)
   ```bash
   cd backend && npm install && cd ..
   cd mobile && npm install && cd ..
   ```
3. Config environment variables
   Crea el archivo `backend/.env`:
   ```env
   PORT=3000
   DATABASE_URL="postgresql://<user>:<password>@<host>/<dbname>"
   JWT_SECRET="tu_secreto_seguro_de_minimo_16_caracteres"
   # Opcional en producción:
   # CORS_ORIGIN="https://tu-dominio.com"
   ```
4. Initialize PostgreSQL Schema
   Ejecuta el script SQL consolidado:
   ```
   backend/sql/001_schema.sql
   ```
5. Start development servers
   - Terminal 1 (Backend API):
     ```bash
     cd backend
     npm run dev
     ```
   - Terminal 2 (Mobile Expo):
     ```bash
     cd mobile
     npx expo start
     ```
   API disponible en `http://localhost:3000/api` (auto-detecta la IP local de Metro en Expo Go).

<p align="right">(<a href="#readme-top">volver al principio</a>)</p>

<!-- ANDROID BUILD AND PUSH NOTIFICATIONS -->
## Android Build and Push Notifications

A partir de Expo SDK 53+, las notificaciones push remotas (FCM) y el módulo nativo `miraesto-share` (burbujas flotantes y *Compartir con → MiraEsto*) requieren un APK compilado:

1. Coloca tu archivo de configuración de cliente en `mobile/google-services.json`.
2. Configura la URL de la API en `mobile/eas.json` (`EXPO_PUBLIC_API_URL`).
3. Sube la llave de servicio **FCM V1 Service Account JSON** únicamente en **Expo Credentials** (`expo.dev → Tu proyecto → Credentials → Android`).
4. Genera el APK de prueba:
   ```bash
   cd mobile
   eas build -p android --profile preview
   ```

<p align="right">(<a href="#readme-top">volver al principio</a>)</p>

<!-- SECURITY NOTES -->
## Security Notes

* El JWT se almacena de forma segura en el dispositivo mediante `expo-secure-store` (Keystore / Keychain).
* Las contraseñas se almacenan hasheadas con `bcryptjs` (política actual: 8 caracteres, 1 mayúscula, 1 número y 1 carácter especial).
* Búsqueda de amigos únicamente por `@username` sin exponer correos electrónicos.
* Validación de acceso (anti-IDOR) en listas, miembros, movimientos de enlaces y reacciones.
* Rate limiting en `/api/auth/login` y `/api/auth/register`.
* **No subir al repositorio:** `backend/.env` ni la llave privada `*firebase-adminsdk*.json` (ambos están ignorados en `.gitignore`).

<p align="right">(<a href="#readme-top">volver al principio</a>)</p>

<!-- LICENSE -->
## License

Distribuido bajo la licencia MIT. Consulte `LICENSE` para obtener más información.

<p align="right">(<a href="#readme-top">volver al principio</a>)</p>

<!-- CONTACT -->
## Contact

Jesús Cardozo - [@dRsUgAr1221](https://twitter.com/dRsUgAr1221) - gsuskr2o@gmail.com

Project Link: [https://github.com/suweed/miraesto](https://github.com/suweed/miraesto)

<p align="right">(<a href="#readme-top">volver al principio</a>)</p>

<!-- MARKDOWN LINKS & IMAGES -->
[contributors-shield]: https://img.shields.io/github/contributors/suweed/miraesto.svg?style=for-the-badge
[contributors-url]: https://github.com/suweed/miraesto/graphs/contributors
[forks-shield]: https://img.shields.io/github/forks/suweed/miraesto.svg?style=for-the-badge
[forks-url]: https://github.com/suweed/miraesto/network/members
[stars-shield]: https://img.shields.io/github/stars/suweed/miraesto.svg?style=for-the-badge
[stars-url]: https://github.com/suweed/miraesto/stargazers
[license-shield]: https://img.shields.io/github/license/suweed/miraesto.svg?style=for-the-badge
[license-url]: https://github.com/suweed/miraesto/blob/main/LICENSE
[issues-shield]: https://img.shields.io/github/issues/suweed/miraesto.svg?style=for-the-badge
[issues-url]: https://github.com/suweed/miraesto/issues
[linkedin-shield]: https://img.shields.io/badge/-LinkedIn-black.svg?style=for-the-badge&logo=linkedin&colorB=555
[linkedin-url]: https://linkedin.com/in/gsuskr2o
[product-screenshot]: mobile/assets/screen.jpg
[ReactNative]: https://img.shields.io/badge/react_native-20232A?style=for-the-badge&logo=react
[ReactNative-url]: https://reactnative.dev/
[Expo]: https://img.shields.io/badge/expo-20232A?style=for-the-badge&logo=expo
[Expo-url]: https://expo.dev/
[Kotlin]: https://img.shields.io/badge/kotlin-20232A?style=for-the-badge&logo=kotlin
[Kotlin-url]: https://kotlinlang.org/
[Node]: https://img.shields.io/badge/node.js-20232A?style=for-the-badge&logo=node.js
[Node-url]: https://nodejs.org/es
[Express]: https://img.shields.io/badge/express-20232A?style=for-the-badge&logo=express
[Express-url]: https://expressjs.com/
[Postgresql]: https://img.shields.io/badge/postgresql-20232A?style=for-the-badge&logo=postgresql
[Postgresql-url]: https://www.postgresql.org/
[Firebase]: https://img.shields.io/badge/firebase-20232A?style=for-the-badge&logo=firebase
[Firebase-url]: https://firebase.google.com/
[Vercel]: https://img.shields.io/badge/vercel-20232A?style=for-the-badge&logo=vercel
[Vercel-url]: https://vercel.com/
