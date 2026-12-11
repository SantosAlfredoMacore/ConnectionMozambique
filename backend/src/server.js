require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const db = require('./config/database');
const publicRoutes = require('./routes/public');
const adminRoutes = require('./routes/admin');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
const origins = (process.env.CORS_ORIGINS || [
  'http://localhost:5500','http://127.0.0.1:5500','http://localhost:3000',
  'https://connectionmozambique.com','https://www.connectionmozambique.com',
  'https://admin.connectionmozambique.com'
].join(',')).split(',').map(v => v.trim()).filter(Boolean);
app.use(cors({
  origin(origin, callback) {
    if (!origin || origins.includes(origin)) return callback(null, true);
    return callback(null, false);
  },
  methods: ['GET','POST','PATCH','PUT','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization'],
  maxAge: 86400
}));
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false }));
app.get('/api/health', async (req, res) => {
  try {
    await db.query('SELECT 1');
    return res.json({ sucesso: true, sistema: 'CONNECTION MOZAMBIQUE API', estado: 'OPERACIONAL', base_dados: 'CONECTADA' });
  } catch (error) {
    return res.status(503).json({ sucesso: false, sistema: 'CONNECTION MOZAMBIQUE API', estado: 'INDISPONIVEL', base_dados: 'SEM LIGACAO' });
  }
});
app.use('/api/public', publicRoutes);
app.use('/api/admin', adminRoutes);
app.use((req, res) => res.status(404).json({ sucesso: false, mensagem: 'Endpoint não encontrado.' }));
app.use((error, req, res, next) => {
  console.error('[API]', error.message);
  if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ sucesso:false, mensagem:'Já existe um registo com esses dados.' });
  if (error.type === 'entity.parse.failed') return res.status(400).json({ sucesso:false, mensagem:'O corpo do pedido contém JSON inválido.' });
  return res.status(500).json({ sucesso:false, mensagem:'Ocorreu um erro interno. Tente novamente mais tarde.' });
});
const PORT = Number(process.env.PORT || 3001);
app.listen(PORT, '0.0.0.0', () => console.log(`CONNECTION MOZAMBIQUE API activa na porta ${PORT}`));
