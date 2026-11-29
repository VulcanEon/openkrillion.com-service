import { auditFlow } from './browser-audit.mjs';
await auditFlow(true, process.argv[2] || 'http://localhost:3051', process.argv[3] || 'output/abyssos-mobile');
