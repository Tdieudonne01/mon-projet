import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import fetch from "node-fetch";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  // API routes FIRST
  app.get("/api/yt/status/:channelId", async (req, res) => {
    const { channelId } = req.params;
    const { videoId: manualVideoId } = req.query;
    try {
      const fetchWithUA = async (url: string) => {
        return fetch(url, {
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
            "Cache-Control": "no-cache",
            "Pragma": "no-cache"
          }
        });
      };

      let url = "";
      if (manualVideoId) {
        url = `https://www.youtube.com/watch?v=${manualVideoId}`;
      } else if (channelId.startsWith("UC")) {
        url = `https://www.youtube.com/channel/${channelId}/live`;
      } else {
        url = `https://www.youtube.com/@${channelId.replace('@', '')}/live`;
      }
      
      let response = await fetchWithUA(url);
      let html = await response.text();

      // If we get a redirect or a page that doesn't look like a live page, try the channel home
      if (html.includes('consent.youtube.com') || html.length < 5000) {
        const homeUrl = channelId.startsWith("UC") 
          ? `https://www.youtube.com/channel/${channelId}` 
          : `https://www.youtube.com/@${channelId.replace('@', '')}`;
        response = await fetchWithUA(homeUrl);
        html = await response.text();
      }

      // Check for live indicators in the HTML
      // YouTube embeds a JSON object called ytInitialData and ytInitialPlayerResponse
      const isLive = html.includes('"isLive":true') || 
                     html.includes('{"style":"LIVE"}') || 
                     html.includes('"label":"LIVE"') ||
                     html.includes('"isLiveStream":true') ||
                     html.includes('"isLiveNow":true') ||
                     html.includes('liveStreamability') ||
                     html.includes('badgeText":{"runs":[{"text":"LIVE"}]}') ||
                     (html.includes('viewCountText') && (html.includes('watching') || html.includes('spectateurs')));
      
      // Extract videoId
      let videoId = "";
      
      // Try multiple regex patterns for videoId
      const videoIdPatterns = [
        /"videoId":"([^"]{11})"/,
        /watch\?v=([^"&?]{11})/,
        /vi\/([^/]{11})\//,
        /"video_id":"([^"]{11})"/,
        /v=([^"&?]{11})/,
        /"videoIds":\["([^"]{11})"/
      ];

      for (const pattern of videoIdPatterns) {
        const match = html.match(pattern);
        if (match && match[1]) {
          videoId = match[1];
          break;
        }
      }

      // If we still don't have a videoId, try to find it in the canonical link or og:video
      if (!videoId) {
        const canonicalMatch = html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([^"]+)">/) ||
                               html.match(/<meta property="og:video:url" content="[^?]*\?v=([^"]+)">/);
        if (canonicalMatch) {
          videoId = canonicalMatch[1];
        }
      }

      // Extract canonical channel ID (UC...)
      let canonicalChannelId = channelId.startsWith("UC") ? channelId : null;
      const channelIdPatterns = [
        /https:\/\/www\.youtube\.com\/channel\/(UC[^"/?#]+)/,
        /"channelId":"(UC[^"]+)"/,
        /browse_id":"(UC[^"]+)"/,
        /externalId":"(UC[^"]+)"/
      ];

      for (const pattern of channelIdPatterns) {
        const match = html.match(pattern);
        if (match && match[1]) {
          canonicalChannelId = match[1];
          break;
        }
      }

      // Extract channel title
      let channelTitle = null;
      const titleMatch = html.match(/<title>([^<]+)<\/title>/) ||
                         html.match(/"title":"([^"]+)"/);
      if (titleMatch) {
        channelTitle = titleMatch[1].replace(" - YouTube", "").replace("YouTube", "").trim();
      }

      // Extract avatar URL
      let avatarUrl = null;
      const avatarPatterns = [
        /"avatar":\{"thumbnails":\[\{"url":"([^"]+)"/,
        /"thumbnail":\{"thumbnails":\[\{"url":"([^"]+)"/,
        /<meta property="og:image" content="([^"]+)">/
      ];

      for (const pattern of avatarPatterns) {
        const match = html.match(pattern);
        if (match && match[1]) {
          avatarUrl = match[1];
          break;
        }
      }

      // Extract thumbnail URL (for the live stream)
      let thumbnailUrl = null;
      if (isLive) {
        const thumbMatch = html.match(/"thumbnail":\{"thumbnails":\[\{"url":"([^"]+)"/);
        if (thumbMatch) {
          thumbnailUrl = thumbMatch[1];
        } else if (videoId) {
          thumbnailUrl = `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`;
        }
      }

      // Extract view count (if live)
      let viewCount = null;
      if (isLive) {
        const viewCountMatch = html.match(/"viewCountText":\{"runs":\[\{"text":"([^"]+)"/) ||
                               html.match(/"shortViewCountText":\{"runs":\[\{"text":"([^"]+)"/);
        if (viewCountMatch) {
          viewCount = viewCountMatch[1].replace(/[^0-9]/g, '');
        }
      }

      res.json({
        isLive,
        videoId,
        viewCount,
        channelTitle,
        avatarUrl,
        thumbnailUrl,
        canonicalChannelId: canonicalChannelId || channelId,
        error: null
      });
    } catch (error) {
      console.error("Error fetching YT status:", error);
      res.status(500).json({ error: "Failed to fetch YouTube status" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
