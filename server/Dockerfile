FROM node:20-slim

# Playwright system deps + headless tools the agent invokes via bash
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates curl wget jq \
    chromium chromium-driver \
    fonts-liberation libnss3 libatk-bridge2.0-0 libdrm2 libxkbcommon0 \
    libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2 \
    imagemagick xdotool scrot \
    python3 python3-pip \
  && rm -rf /var/lib/apt/lists/*

ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
ENV PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium

WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund && npm cache clean --force

COPY . .

# Agent home — mounted as volume, but seed structure here for first run
RUN mkdir -p /app/agent_home/{memory/conversations,sessions/CURRENT,knowledge,screenshots,metrics,workspace}

ENV AGENT_HOME=/app/agent_home
ENV PORT=3000
EXPOSE 3000

CMD ["node", "src/server.js"]
