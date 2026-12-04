// Secrets (JWT_SECRET, ELEVENLABS_API_KEY) live in .env next to this file,
// which is git-ignored. Copy .env.example to .env and fill it in.
module.exports = {
  apps: [{
    name: 'taizen-video',
    script: 'dist/main.js',
    cwd: __dirname,
    env: {
      PORT: 3210,
    }
  }]
};
