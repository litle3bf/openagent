FROM ubuntu:22.04

ENV DEBIAN_FRONTEND=noninteractive
ENV LANG=C.UTF-8
ENV LC_ALL=C.UTF-8

RUN apt-get update && apt-get install -y --no-install-recommends \
    xvfb x11vnc fluxbox xcompmgr \
    xterm wmctrl xdotool scrot xclip \
    fonts-liberation fonts-dejavu \
    imagemagick ffmpeg pandoc \
    tesseract-ocr tesseract-ocr-por tesseract-ocr-eng \
    python3 python3-pip \
    curl wget git jq ripgrep ca-certificates \
    libnss3 libatk-bridge2.0-0 libdrm2 libxkbcommon0 libxcomposite1 \
    libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2 libgtk-3-0 \
  && rm -rf /var/lib/apt/lists/*

# Install Google Chrome stable (snap chromium has AppArmor issues under Xvfb)
RUN wget -q https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb \
    && apt-get update \
    && apt-get install -y --no-install-recommends ./google-chrome-stable_current_amd64.deb \
    && rm google-chrome-stable_current_amd64.deb \
    && rm -rf /var/lib/apt/lists/*

COPY fluxbox /root/.fluxbox
COPY startup.sh /startup.sh
RUN chmod +x /startup.sh

EXPOSE 5900
CMD ["/startup.sh"]
