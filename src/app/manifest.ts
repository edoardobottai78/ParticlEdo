import type { MetadataRoute } from "next"
export default function manifest(): MetadataRoute.Manifest {
  return { name: "ParticlEdo", short_name: "ParticlEdo", start_url: "/", display: "standalone", background_color: "#f6f7f5", theme_color: "#f6f7f5", icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }] }
}
