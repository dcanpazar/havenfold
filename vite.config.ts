export default {
  base: "./",
  server: {
    strictPort: true,
    proxy: { "/api": "http://127.0.0.1:8787" },
  },
};
