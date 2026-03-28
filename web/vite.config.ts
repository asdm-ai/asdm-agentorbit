import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import svgr from 'vite-plugin-svgr';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

// Get __dirname in ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Get process ID file path
const PID_FILE = path.join(__dirname, '.vite-dev-server.pid');

// Clean up port on startup
function cleanupPort() {
  try {
    if (fs.existsSync(PID_FILE)) {
      const pid = parseInt(fs.readFileSync(PID_FILE, 'utf-8').trim());
      if (pid && !isNaN(pid)) {
        try {
          // Try to kill the process
          process.kill(pid, 'SIGTERM');
          console.log(`[Vite] Killed previous server process (PID: ${pid})`);
        } catch (err) {
          // Process doesn't exist, that's fine
          console.log(`[Vite] Previous server process (PID: ${pid}) not running`);
        }
      }
      fs.unlinkSync(PID_FILE);
    }
  } catch (err) {
    console.error('[Vite] Error cleaning up port:', err);
  }
}

// Save current process ID
function savePid() {
  try {
    fs.writeFileSync(PID_FILE, process.pid.toString());
  } catch (err) {
    console.error('[Vite] Error saving PID:', err);
  }
}

// Clean up on exit
function setupCleanupHandlers() {
  const cleanup = () => {
    try {
      if (fs.existsSync(PID_FILE)) {
        fs.unlinkSync(PID_FILE);
      }
    } catch (err) {
      console.error('[Vite] Error cleaning up PID file:', err);
    }
  };

  process.on('exit', cleanup);
  process.on('SIGINT', () => {
    cleanup();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    cleanup();
    process.exit(0);
  });
}

// Clean up on startup
cleanupPort();

// Setup cleanup handlers
setupCleanupHandlers();

// Save current PID
savePid();

// Base path for deployment (e.g., '/_digidev' for production subpath)
// Set VITE_BASE_PATH environment variable for custom base path
const BASE_PATH = process.env.VITE_BASE_PATH || '/';

// https://vitejs.dev/config/
export default defineConfig({
  base: BASE_PATH,
  plugins: [
    react(),
    svgr({
      svgrOptions: {
        icon: true,
        exportType: 'named',
        namedExport: 'ReactComponent',
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5183,
    strictPort: true, // Fail if port is already in use
    host: '0.0.0.0', // Listen on all interfaces
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/ws': {
        target: 'http://localhost:3001',
        ws: true,
        changeOrigin: true,
      },
      // 实例代理：用于开发环境访问 Docker 容器的 Gateway（含 WebSocket）
      '/_instance': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        ws: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
});
