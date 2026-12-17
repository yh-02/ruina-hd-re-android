package com.ruina.hd.re;

import java.util.Locale;

/** MIME lookup for WebView asset interception. (Loopback HTTP server removed in v138.) */
final class AssetServer {
    private AssetServer() {}

    static String mime(String p) {
        int dot = p.lastIndexOf('.');
        String e = dot >= 0 ? p.substring(dot + 1).toLowerCase(Locale.ROOT) : "";
        switch (e) {
            case "html": return "text/html";
            case "css": return "text/css";
            case "js": return "application/javascript";
            case "json": return "application/json";
            case "png": return "image/png";
            case "jpg": case "jpeg": return "image/jpeg";
            case "webp": return "image/webp";
            case "ogg": return "audio/ogg";
            case "wav": return "audio/wav";
            case "mid": case "midi": return "audio/midi";
            case "ttf": return "font/ttf";
            case "txt": return "text/plain";
            default: return "application/octet-stream";
        }
    }
}
