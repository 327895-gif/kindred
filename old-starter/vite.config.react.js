// CLUE: /ws is proxied to the signaling server (server/index.js on :3001) so the browser only talks to one origin.
export default { server: { host: true, port: 5173, proxy: { '/ws': { target: 'ws://localhost:3001', ws: true } } } }
