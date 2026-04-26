module.exports = {
  apps: [{
    name: 'taizen-video',
    script: 'dist/main.js',
    cwd: '/root/taizen-video',
    env: {
      PORT: 3210,
      JWT_SECRET: 'taizen-secret-change-me',
    }
  }]
};
