import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

const OG_IMAGE_PATH = "/images/ldn-og-banner.png";

function socialMetaPlugin(publicOrigin: string): Plugin {
  const cleanOrigin = publicOrigin.trim().replace(/\/+$/, "");
  const ogImageUrl = cleanOrigin ? `${cleanOrigin}${OG_IMAGE_PATH}` : OG_IMAGE_PATH;

  const extraTags = [
    cleanOrigin ? `<meta property="og:url" content="${cleanOrigin}/" />` : "",
    cleanOrigin.startsWith("https://")
      ? `<meta property="og:image:secure_url" content="${ogImageUrl}" />`
      : "",
  ]
    .filter(Boolean)
    .join("\n    ");

  return {
    name: "ldn-social-meta",
    transformIndexHtml(html) {
      return html
        .replace(/__OG_IMAGE_URL__/g, ogImageUrl)
        .replace("<!-- __OG_EXTRA_TAGS__ -->", extraTags);
    },
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const publicOrigin = env.VITE_PUBLIC_URL || env.VITE_SITE_URL || "";

  return {
    plugins: [
      tailwindcss(),
      react({
        babel: {
          plugins: [["babel-plugin-react-compiler"]],
        },
      }),
      socialMetaPlugin(publicOrigin),
    ],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
        "@/components": path.resolve(__dirname, "./src/components"),
      },
    },
  };
});
