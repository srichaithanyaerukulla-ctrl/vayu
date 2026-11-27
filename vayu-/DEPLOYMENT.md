# VAYU 2.0 — Self-Deployment Guide

This guide provides step-by-step instructions for hosting and running **VAYU 2.0** on your own infrastructure (local machine, private server, VPS, or Docker container).

---

## Prerequisites

- **Node.js**: v20.0.0 or higher
- **npm**: v9.0.0 or higher
- *(Optional)* **Docker & Docker Compose**: For containerised deployment

---

## Option 1: One-Click Startup (Recommended for Local / Quick Run)

### Windows
Double-click `start.bat` or run in terminal:
```cmd
start.bat
```

### Linux / macOS
Make the script executable and run:
```bash
chmod +x start.sh
./start.sh
```

The script will automatically:
1. Copy `.env.example` to `.env` if not present
2. Install dependencies (`npm install --legacy-peer-deps`)
3. Build the client assets and server bundle (`npm run build`)
4. Launch the production server at **`http://localhost:3000`**

---

## Option 2: Docker Container Deployment

### Using Docker Compose (Simplest)
1. Ensure your `.env` file contains your `GEMINI_API_KEY`:
   ```bash
   cp .env.example .env
   # Edit .env with your favorite editor
   ```
2. Start the container:
   ```bash
   docker compose up --build -d
   ```
3. Open your browser at **`http://localhost:3000`**.
4. To view logs:
   ```bash
   docker compose logs -f
   ```
5. To stop:
   ```bash
   docker compose down
   ```

### Using Plain Docker
```bash
# Build the Docker image
docker build -t vayu-platform .

# Run container on port 3000
docker run -d --name vayu \
  -p 3000:3000 \
  -e GEMINI_API_KEY="your_api_key_here" \
  vayu-platform
```

---

## Option 3: Manual Production Setup (VPS / Cloud Server)

Follow these steps for deploying onto Ubuntu / Debian / Fedora / AWS EC2 / DigitalOcean / Hetzner:

### 1. Clone or Extract Files
```bash
git clone <your-repo-url> /opt/vayu
# OR extract the provided vayu-2.0-deployment.zip to /opt/vayu
cd /opt/vayu
```

### 2. Configure Environment
```bash
cp .env.example .env
nano .env
```
Provide:
- `GEMINI_API_KEY`: Your Google AI Studio API key
- `PORT`: (default 3000)

### 3. Install & Build
```bash
npm install --legacy-peer-deps
npm run build
npm test # Verifies CPCB breakpoints, AIRSHIFT engine, and Home Guard logic
```

### 4. Run via PM2 (Process Manager)
Keep VAYU running in the background and auto-restarting on reboots:
```bash
# Install PM2 globally
npm install -g pm2

# Start VAYU
pm2 start dist/server.mjs --name "vayu"

# Save process list for startup
pm2 save
pm2 startup
```

### 5. Nginx Reverse Proxy & SSL (Optional, for public domain)
Add this server block to `/etc/nginx/sites-available/vayu`:
```nginx
server {
    server_name air.yourdomain.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```
Enable SSL via Let's Encrypt:
```bash
sudo certbot --nginx -d air.yourdomain.com
```

---

## API Endpoints Verification

Once started, verify that the health check and data endpoints respond properly:

| Endpoint | Method | Description |
|---|---|---|
| `/api/health` | `GET` | Returns `{"ok": true}` |
| `/api/environment?city=New+Delhi&lat=28.6139&lng=77.209` | `GET` | Live CPCB + US AQI, pollutants, and Open-Meteo grid provenance |
| `/api/airshift/simulate` | `POST` | Simulates personal dose vs. transport emissions |
| `/api/home-guard/evaluate` | `POST` | Evaluates indoor infiltration, ventilation windows, and risk factors |
| `/api/decisions/explain` | `POST` | Gemini-powered 6-part explainable decision grounding |

Example check:
```bash
curl http://localhost:3000/api/health
```
Expected output:
```json
{"ok":true}
```
