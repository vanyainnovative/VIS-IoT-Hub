# Deployment Guide

## Deploy Backend to Hostinger

### Prerequisites
- Hostinger Business Plan (or VPS)
- SSH access
- MySQL database
- Domain name (optional)

---

## Step 1: Connect to Hostinger Server

```bash
ssh user@your-hostinger-ip
# Or via Hostinger File Manager
```

---

## Step 2: Install Node.js

```bash
# SSH into server
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Verify
node --version
npm --version
```

---

## Step 3: Upload Backend Files

### Option A: Git Clone
```bash
cd /home/username/public_html
git clone https://github.com/vanyainnovative/VIS-IoT-Hub.git
cd VIS-IoT-Hub/backend
```

### Option B: Upload via FTP/File Manager
1. Download backend folder
2. Upload to Hostinger File Manager
3. Extract if zipped

---

## Step 4: Install Dependencies

```bash
cd backend
npm install
```

---

## Step 5: Configure Environment

```bash
cp .env.example .env
nano .env  # Edit with your settings
```

Update these values:
```env
PORT=3000
DB_HOST=your-hostinger-db-host
DB_USER=your_db_user
DB_PASSWORD=your_db_password
DB_NAME=iot_mvp
MQTT_BROKER_URL=mqtt://test.mosquitto.org
JWT_SECRET=your_super_secret_key
```

---

## Step 6: Setup Database

```bash
npm run setup-db
npm run seed-db
```

---

## Step 7: Start Backend (Using PM2 for Persistence)

```bash
# Install PM2 globally
sudo npm install -g pm2

# Start application
pm2 start src/index.js --name "vis-iot-hub"

# Save to startup
pm2 startup
pm2 save

# Check status
pm2 status
pm2 logs vis-iot-hub
```

---

## Step 8: Setup Reverse Proxy (Nginx)

```bash
# Create nginx config
sudo nano /etc/nginx/sites-available/vis-iot-hub
```

Add this configuration:
```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://localhost:3000;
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

Enable the site:
```bash
sudo ln -s /etc/nginx/sites-available/vis-iot-hub /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

---

## Step 9: Setup SSL/HTTPS

```bash
# Install Certbot
sudo apt-get install certbot python3-certbot-nginx

# Get SSL certificate
sudo certbot --nginx -d your-domain.com

# Auto-renewal
sudo systemctl enable certbot.timer
```

---

## Step 10: Deploy React Native Web

```bash
cd app
npm ci
npm run build:web

# Upload the CONTENTS of app/web-build/ to the website document root
# (usually public_html/). index.html must be directly inside that folder.
```

This repository includes a GitHub Actions workflow at
`.github/workflows/deploy-hostinger.yml`. It builds the app on pushes to
`develop` and uploads `app/web-build/` over FTPS to the domain-specific destination
configured by `HOSTINGER_SERVER_DIR`. For the temporary website, Hostinger suggests:
`domains/springgreen-dove-921011.hostingersite.com/public_html`. Configure these GitHub repository Actions secrets:

- `HOSTINGER_FTP_SERVER`: the FTP host shown in Hostinger, hostname only (no `ftp://`).
- `HOSTINGER_FTP_USERNAME` and `HOSTINGER_FTP_PASSWORD`: the FTP account credentials.
- `HOSTINGER_SERVER_DIR`: the target document-root path. The workflow adds the trailing slash required by the FTP deployment action.

The workflow currently targets:
`domains/springgreen-dove-921011.hostingersite.com/public_html/`. The trailing
slash is required by the FTP deployment action.

Optionally configure repository Actions variables `EXPO_PUBLIC_API_URL` and
`EXPO_PUBLIC_WS_URL` to the public backend URL. If the backend is reverse-proxied
on the same origin as the website, set both to that HTTPS origin. Without these
variables, the app uses the website's own origin for its API and WebSocket.

Since this workflow publishes the built site, disable Hostinger's direct Git
auto-deployment to the same document root (or configure it to deploy somewhere
else). Otherwise its source checkout can overwrite the built `index.html`.

The local `app/.env` is ignored by Git and is not included in this production
build. Do not set production API variables to `127.0.0.1`: that address would
refer to each visitor's own computer. Host the backend separately or reverse-
proxy it on the website origin before expecting login/device data to work.

---

## Step 11: Configure Firewall

```bash
# Allow HTTP, HTTPS, and API port
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 3000/tcp
sudo ufw allow 1883/tcp  # MQTT
```

---

## Verify Deployment

```bash
# Check backend is running
curl http://localhost:3000/health

# Check logs
pm2 logs vis-iot-hub

# Monitor in real-time
pm2 monit
```

---

## Access Your App

- **Backend API:** `https://your-domain.com/api`
- **Web Dashboard:** `https://your-domain.com/app`
- **Health Check:** `https://your-domain.com/health`

---

## Troubleshooting

### Website returns 403 Forbidden

- Confirm `public_html/index.html` exists; upload the contents of `app/web-build/`,
    not the repository root or the `web-build` directory as an extra nested folder.
- Check that directories are readable/traversable (typically `755`) and files are
    readable (typically `644`), and remove any deny rule affecting the site root.
- On shared hosting, confirm the domain's document root is the directory where
    the built `index.html` was deployed.

### Backend won't start
```bash
pm2 logs vis-iot-hub
# Check for errors
```

### Database connection failed
```bash
# Test MySQL connection
mysql -h DB_HOST -u DB_USER -p DB_NAME
```

### WebSocket not connecting
```bash
# Check firewall
sudo ufw status

# Check nginx config
sudo nginx -t
```

### SSL certificate issues
```bash
sudo certbot renew --dry-run
sudo systemctl restart nginx
```

---

## Useful Commands

```bash
# View running apps
pm2 list

# Restart app
pm2 restart vis-iot-hub

# Stop app
pm2 stop vis-iot-hub

# View logs
pm2 logs vis-iot-hub --lines 50

# Monitor resources
pm2 monit

# Check server status
df -h  # Disk space
free -m  # Memory
top  # CPU usage
```

---

## Build Mobile Apps

### iOS
```bash
cd app
eas build --platform ios
# Follow prompts for App Store credentials
```

### Android
```bash
cd app
eas build --platform android
# Follow prompts for Google Play credentials
```

---

## Next Steps

1. ✅ Backend deployed on Hostinger
2. ✅ React Native web deployed
3. Submit iOS app to App Store
4. Submit Android app to Google Play
5. Monitor and maintain

---
