import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "نَسَق | نظام إدارة متجر الملابس",
    short_name: "نَسَق",
    lang: "ar",
    dir: "rtl",
    description: "نظام نَسَق لإدارة متجر الملابس والمبيعات والمخزون.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F6F3EE",
    theme_color: "#292724",
    icons: [
      {
        src: "/icons/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
